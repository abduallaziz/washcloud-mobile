import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface DayStats {
  date: string
  orders: number
  revenue: number
  tax: number
}

export default function ReportsScreen() {
  const [session,    setSession]    = useState<any>(null)
  const [loading,    setLoading]    = useState(true)
  const [period,     setPeriod]     = useState<'today' | 'week' | 'month'>('today')
  const [stats,      setStats]      = useState({
    totalOrders: 0, totalRevenue: 0, totalTax: 0,
    avgOrder: 0, topServices: [] as { name: string; count: number; revenue: number }[],
    payBreakdown: [] as { method: string; count: number; total: number }[],
    dailyStats: [] as DayStats[],
  })

  const PAY_LABELS: Record<string, { label: string; emoji: string; color: string }> = {
    cash:       { label: 'نقد',        emoji: '💵', color: '#00e5a0' },
    mada:       { label: 'مدى',        emoji: '🏧', color: '#00b4d8' },
    visa:       { label: 'فيزا',       emoji: '💳', color: '#4a90d9' },
    mastercard: { label: 'ماستر كارد', emoji: '🔴', color: '#ff5566' },
  }

  useEffect(() => { loadSession() }, [])
  useEffect(() => { if (session) loadStats(session.tenant_id) }, [period, session])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
  }

  async function loadStats(tenant_id: string) {
    setLoading(true)

    const now   = new Date()
    let fromDate: Date

    if (period === 'today') {
      fromDate = new Date(now); fromDate.setHours(0, 0, 0, 0)
    } else if (period === 'week') {
      fromDate = new Date(now); fromDate.setDate(now.getDate() - 7)
    } else {
      fromDate = new Date(now); fromDate.setDate(1); fromDate.setHours(0, 0, 0, 0)
    }

    const { data: orders } = await supabase
      .from('orders')
      .select('total, subtotal, tax, payment_method, created_at, order_items(service_name, price, qty)')
      .eq('tenant_id', tenant_id)
      .gte('created_at', fromDate.toISOString())
      .eq('status', 'completed')

    if (!orders) { setLoading(false); return }

    const totalRevenue = orders.reduce((s, o) => s + (o.total || 0), 0)
    const totalTax     = orders.reduce((s, o) => s + (o.tax  || 0), 0)
    const avgOrder     = orders.length ? totalRevenue / orders.length : 0

    // Top services
    const svcMap: Record<string, { name: string; count: number; revenue: number }> = {}
    orders.forEach(o => {
      (o.order_items as any[] || []).forEach(i => {
        if (!svcMap[i.service_name]) svcMap[i.service_name] = { name: i.service_name, count: 0, revenue: 0 }
        svcMap[i.service_name].count   += i.qty
        svcMap[i.service_name].revenue += i.price * i.qty
      })
    })
    const topServices = Object.values(svcMap).sort((a, b) => b.count - a.count).slice(0, 5)

    // Pay breakdown
    const payMap: Record<string, { count: number; total: number }> = {}
    orders.forEach(o => {
      const m = o.payment_method || 'cash'
      if (!payMap[m]) payMap[m] = { count: 0, total: 0 }
      payMap[m].count++
      payMap[m].total += o.total || 0
    })
    const payBreakdown = Object.entries(payMap).map(([method, v]) => ({ method, ...v }))

    // Daily stats
    const dayMap: Record<string, DayStats> = {}
    orders.forEach(o => {
      const day = o.created_at.slice(0, 10)
      if (!dayMap[day]) dayMap[day] = { date: day, orders: 0, revenue: 0, tax: 0 }
      dayMap[day].orders++
      dayMap[day].revenue += o.total || 0
      dayMap[day].tax     += o.tax   || 0
    })
    const dailyStats = Object.values(dayMap).sort((a, b) => b.date.localeCompare(a.date))

    setStats({ totalOrders: orders.length, totalRevenue, totalTax, avgOrder, topServices, payBreakdown, dailyStats })
    setLoading(false)
  }

  const fmt = (n: number) => n.toLocaleString('ar-SA', { maximumFractionDigits: 0 })
  const maxRevenue = Math.max(...stats.dailyStats.map(d => d.revenue), 1)

  return (
    <View style={S.screen}>
      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>📊 التقارير</Text>
      </View>

      {/* Period selector */}
      <View style={S.periodRow}>
        {([
          { id: 'today', label: 'اليوم'  },
          { id: 'week',  label: 'الأسبوع' },
          { id: 'month', label: 'الشهر'   },
        ] as { id: 'today' | 'week' | 'month'; label: string }[]).map(p => (
          <TouchableOpacity key={p.id} onPress={() => setPeriod(p.id)}
            style={[S.periodBtn, period === p.id && S.periodBtnActive]}>
            <Text style={[S.periodBtnText, period === p.id && { color: '#00d4ff' }]}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>

          {/* Main stats */}
          <View style={S.statsGrid}>
            {[
              { l: 'عدد الطلبات',    v: stats.totalOrders,              color: '#00d4ff', icon: '🛒' },
              { l: 'إجمالي الإيرادات',v: `${fmt(stats.totalRevenue)} ر.س`,color: '#00e5a0', icon: '💰' },
              { l: 'ضريبة VAT',      v: `${fmt(stats.totalTax)} ر.س`,   color: '#a78bfa', icon: '🏛️' },
              { l: 'متوسط الطلب',    v: `${fmt(stats.avgOrder)} ر.س`,   color: '#f0c040', icon: '📈' },
            ].map((s, i) => (
              <View key={i} style={[S.statCard, { borderColor: s.color + '25', backgroundColor: s.color + '08' }]}>
                <Text style={{ fontSize: 22, marginBottom: 6 }}>{s.icon}</Text>
                <Text style={[S.statValue, { color: s.color }]}>{s.v}</Text>
                <Text style={S.statLabel}>{s.l}</Text>
              </View>
            ))}
          </View>

          {/* Pay breakdown */}
          {stats.payBreakdown.length > 0 && (
            <View style={S.card}>
              <Text style={S.cardTitle}>💳 طرق الدفع</Text>
              {stats.payBreakdown.map((p, i) => {
                const cfg = PAY_LABELS[p.method] || { label: p.method, emoji: '💳', color: '#8aaac8' }
                const pct = stats.totalRevenue ? (p.total / stats.totalRevenue * 100) : 0
                return (
                  <View key={i} style={{ marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: cfg.color }}>{cfg.emoji} {cfg.label}</Text>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#ddeeff' }}>{fmt(p.total)} ر.س</Text>
                        <Text style={{ fontSize: 10, color: '#5a7a9a' }}>{p.count} طلب · {pct.toFixed(0)}%</Text>
                      </View>
                    </View>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: '#1a2d4a', overflow: 'hidden' }}>
                      <View style={{ height: '100%', borderRadius: 3, backgroundColor: cfg.color, width: `${pct}%` }} />
                    </View>
                  </View>
                )
              })}
            </View>
          )}

          {/* Top services */}
          {stats.topServices.length > 0 && (
            <View style={S.card}>
              <Text style={S.cardTitle}>🏆 أكثر الخدمات طلباً</Text>
              {stats.topServices.map((s, i) => {
                const maxCount = stats.topServices[0].count
                const pct = (s.count / maxCount * 100)
                const colors = ['#f0c040', '#00d4ff', '#a78bfa', '#00e5a0', '#ff5566']
                const color  = colors[i] || '#8aaac8'
                return (
                  <View key={i} style={{ marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[S.rank, { backgroundColor: color + '20', borderColor: color + '40' }]}>
                          <Text style={{ fontSize: 11, fontWeight: '900', color }}>{i + 1}</Text>
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#ddeeff' }}>{s.name}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#00e5a0' }}>{fmt(s.revenue)} ر.س</Text>
                        <Text style={{ fontSize: 10, color: '#5a7a9a' }}>{s.count}×</Text>
                      </View>
                    </View>
                    <View style={{ height: 5, borderRadius: 3, backgroundColor: '#1a2d4a', overflow: 'hidden' }}>
                      <View style={{ height: '100%', borderRadius: 3, backgroundColor: color, width: `${pct}%` }} />
                    </View>
                  </View>
                )
              })}
            </View>
          )}

          {/* Daily stats */}
          {stats.dailyStats.length > 0 && (
            <View style={S.card}>
              <Text style={S.cardTitle}>📅 مبيعات يومية</Text>
              {stats.dailyStats.map((d, i) => {
                const pct = (d.revenue / maxRevenue * 100)
                return (
                  <View key={i} style={{ marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                      <Text style={{ fontSize: 12, color: '#8aaac8' }}>{d.date}</Text>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#00e5a0' }}>{fmt(d.revenue)} ر.س</Text>
                        <Text style={{ fontSize: 10, color: '#5a7a9a' }}>{d.orders} طلب</Text>
                      </View>
                    </View>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: '#1a2d4a', overflow: 'hidden' }}>
                      <View style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg,#00d4ff,#00e5a0)', backgroundColor: '#00d4ff', width: `${pct}%` }} />
                    </View>
                  </View>
                )
              })}
            </View>
          )}

          {stats.totalOrders === 0 && (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>📊</Text>
              <Text style={S.emptyText}>لا توجد بيانات للفترة المحددة</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  )
}

const S = StyleSheet.create({
  screen:          { flex: 1, backgroundColor: '#060d1a' },
  header:          { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:         { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:     { color: '#8aaac8', fontSize: 18 },
  headerTitle:     { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  periodRow:       { flexDirection: 'row', padding: 14, paddingBottom: 0, gap: 8 },
  periodBtn:       { flex: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)' },
  periodBtnActive: { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' },
  periodBtnText:   { fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  statsGrid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14, marginTop: 14 },
  statCard:        { width: '47%', borderRadius: 16, padding: 14, borderWidth: 1 },
  statValue:       { fontSize: 16, fontWeight: '900', marginBottom: 2 },
  statLabel:       { fontSize: 10, color: '#5a7a9a' },
  card:            { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1a2d4a' },
  cardTitle:       { fontSize: 13, fontWeight: '900', color: '#ddeeff', marginBottom: 14 },
  rank:            { width: 24, height: 24, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty:           { alignItems: 'center', padding: 60 },
  emptyText:       { color: '#5a7a9a', fontSize: 14 },
})
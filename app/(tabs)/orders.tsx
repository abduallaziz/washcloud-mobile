import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

const PAY_METHODS: Record<string, { label: string; emoji: string; color: string }> = {
  cash:       { label: 'نقد',        emoji: '💵', color: '#00e5a0' },
  mada:       { label: 'مدى',        emoji: '🏧', color: '#00b4d8' },
  visa:       { label: 'فيزا',       emoji: '💳', color: '#4a90d9' },
  mastercard: { label: 'ماستر كارد', emoji: '🔴', color: '#ff5566' },
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  completed: { label: 'مكتمل',  color: '#00e5a0' },
  pending:   { label: 'معلق',   color: '#f0c040' },
  cancelled: { label: 'ملغي',   color: '#ff5566' },
  refunded:  { label: 'مسترجع', color: '#a78bfa' },
}

interface Order {
  id: string
  total: number
  subtotal: number
  tax: number
  payment_method: string
  status: string
  created_at: string
  customers?: { name: string; phone: string }
  vehicles?:  { plate: string }
  order_items?: { service_name: string; price: number; qty: number }[]
}

export default function OrdersScreen() {
  const [session,   setSession]   = useState<any>(null)
  const [orders,    setOrders]    = useState<Order[]>([])
  const [loading,   setLoading]   = useState(true)
  const [search,    setSearch]    = useState('')
  const [filter,    setFilter]    = useState('all')
  const [expanded,  setExpanded]  = useState<string | null>(null)
  const [todayStats,setTodayStats]= useState({ count: 0, revenue: 0 })

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadOrders(s.tenant_id)
  }

  async function loadOrders(tenant_id: string) {
    const { data } = await supabase
      .from('orders')
      .select('*, customers(name,phone), vehicles(plate), order_items(service_name,price,qty)')
      .eq('tenant_id', tenant_id)
      .order('created_at', { ascending: false })
      .limit(100)
    setOrders(data || [])

    // Today stats
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const todayOrders = (data || []).filter(o => new Date(o.created_at) >= today)
    setTodayStats({
      count:   todayOrders.length,
      revenue: todayOrders.reduce((s, o) => s + (o.total || 0), 0),
    })
    setLoading(false)
  }

  const filtered = orders.filter(o => {
    if (filter !== 'all' && o.status !== filter) return false
    if (search) {
      const s = search.toLowerCase()
      if (!o.vehicles?.plate?.toLowerCase().includes(s) &&
          !o.customers?.phone?.includes(s) &&
          !o.id.slice(-8).toLowerCase().includes(s)) return false
    }
    return true
  })

  const fmt = (n: number) => n.toLocaleString('ar-SA', { maximumFractionDigits: 0 })

  return (
    <View style={S.screen}>
      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>📋 الطلبات</Text>
      </View>

      {/* Today stats */}
      <View style={S.statsRow}>
        <View style={S.statCard}>
          <Text style={S.statValue}>{todayStats.count}</Text>
          <Text style={S.statLabel}>طلبات اليوم</Text>
        </View>
        <View style={[S.statCard, { borderColor: 'rgba(0,229,160,0.2)', backgroundColor: 'rgba(0,229,160,0.05)' }]}>
          <Text style={[S.statValue, { color: '#00e5a0' }]}>{fmt(todayStats.revenue)} ر.س</Text>
          <Text style={S.statLabel}>إيرادات اليوم</Text>
        </View>
      </View>

      {/* Search */}
      <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
        <TextInput style={S.searchInput} placeholder="🔍 ابحث بالبلاكة أو الجوال أو رقم الطلب"
          placeholderTextColor="#5a7a9a" value={search} onChangeText={setSearch} />
      </View>

      {/* Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={S.filterRow}>
        {[
          { id: 'all',       label: 'الكل'     },
          { id: 'completed', label: '✅ مكتمل'  },
          { id: 'pending',   label: '⏳ معلق'   },
          { id: 'cancelled', label: '❌ ملغي'   },
          { id: 'refunded',  label: '↩️ مسترجع' },
        ].map(f => (
          <TouchableOpacity key={f.id} onPress={() => setFilter(f.id)}
            style={[S.filterTab, filter === f.id && S.filterTabActive]}>
            <Text style={[S.filterTabText, filter === f.id && { color: '#00d4ff' }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Text style={S.countText}>{filtered.length} طلب</Text>
          {filtered.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>📋</Text>
              <Text style={S.emptyText}>لا توجد طلبات</Text>
            </View>
          ) : filtered.map(order => {
            const st  = STATUS_CONFIG[order.status] || STATUS_CONFIG.completed
            const pay = PAY_METHODS[order.payment_method] || { label: order.payment_method, emoji: '💳', color: '#8aaac8' }
            const isExpanded = expanded === order.id

            return (
              <TouchableOpacity key={order.id} onPress={() => setExpanded(isExpanded ? null : order.id)}
                style={[S.card, { borderColor: st.color + '25' }]}>
                <View style={S.cardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <Text style={S.orderNum}>#{order.id.slice(-8).toUpperCase()}</Text>
                      <View style={[S.statusBadge, { backgroundColor: st.color + '15', borderColor: st.color + '30' }]}>
                        <Text style={[S.statusText, { color: st.color }]}>{st.label}</Text>
                      </View>
                    </View>
                    {order.vehicles?.plate && (
                      <Text style={S.plate}>🚗 {order.vehicles.plate}</Text>
                    )}
                    {order.customers?.phone && (
                      <Text style={S.phone}>📞 {order.customers.phone}</Text>
                    )}
                    <Text style={S.date}>
                      {new Date(order.created_at).toLocaleString('ar-SA', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={S.total}>{fmt(order.total)} ر.س</Text>
                    <Text style={[S.payMethod, { color: pay.color }]}>{pay.emoji} {pay.label}</Text>
                    <Text style={{ color: '#5a7a9a', fontSize: 12, marginTop: 4 }}>{isExpanded ? '▲' : '▼'}</Text>
                  </View>
                </View>

                {isExpanded && (
                  <View style={S.expandedBox}>
                    <View style={S.divider} />
                    {order.order_items?.map((item, i) => (
                      <View key={i} style={S.itemRow}>
                        <Text style={S.itemName}>{item.service_name} ×{item.qty}</Text>
                        <Text style={S.itemPrice}>{(item.price * item.qty).toFixed(0)} ر.س</Text>
                      </View>
                    ))}
                    <View style={S.divider} />
                    <View style={S.itemRow}>
                      <Text style={S.itemLabel}>المجموع</Text>
                      <Text style={S.itemVal}>{fmt(order.subtotal || 0)} ر.س</Text>
                    </View>
                    <View style={S.itemRow}>
                      <Text style={S.itemLabel}>VAT 15%</Text>
                      <Text style={S.itemVal}>{fmt(order.tax || 0)} ر.س</Text>
                    </View>
                    <View style={[S.itemRow, { marginTop: 4 }]}>
                      <Text style={[S.itemLabel, { color: '#00d4ff', fontWeight: '900', fontSize: 15 }]}>الإجمالي</Text>
                      <Text style={[S.itemVal, { color: '#00d4ff', fontWeight: '900', fontSize: 15 }]}>{fmt(order.total)} ر.س</Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            )
          })}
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
  statsRow:        { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 0 },
  statCard:        { flex: 1, backgroundColor: '#0b1528', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', backgroundColor: 'rgba(0,212,255,0.05)' },
  statValue:       { fontSize: 20, fontWeight: '900', color: '#00d4ff', marginBottom: 2 },
  statLabel:       { fontSize: 11, color: '#5a7a9a' },
  searchInput:     { backgroundColor: '#0b1528', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 10, color: '#ddeeff', fontSize: 13, marginTop: 14, textAlign: 'right' },
  filterRow:       { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1a2d4a' },
  filterTab:       { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  filterTabActive: { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' },
  filterTabText:   { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  countText:       { fontSize: 11, color: '#5a7a9a', marginBottom: 10 },
  card:            { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1 },
  cardTop:         { flexDirection: 'row', gap: 10 },
  orderNum:        { fontSize: 13, fontWeight: '900', color: '#ddeeff', fontFamily: 'monospace' },
  statusBadge:     { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  statusText:      { fontSize: 10, fontWeight: '700' },
  plate:           { fontSize: 13, color: '#00d4ff', fontWeight: '700', marginBottom: 2 },
  phone:           { fontSize: 11, color: '#5a7a9a', marginBottom: 2 },
  date:            { fontSize: 10, color: '#3a5a7a' },
  total:           { fontSize: 16, fontWeight: '900', color: '#00e5a0', marginBottom: 4 },
  payMethod:       { fontSize: 11, fontWeight: '700' },
  expandedBox:     { marginTop: 10 },
  divider:         { height: 1, backgroundColor: '#1a2d4a', marginVertical: 8 },
  itemRow:         { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  itemName:        { fontSize: 13, color: '#ddeeff' },
  itemPrice:       { fontSize: 13, fontWeight: '700', color: '#00d4ff' },
  itemLabel:       { fontSize: 12, color: '#5a7a9a' },
  itemVal:         { fontSize: 12, color: '#ddeeff', fontWeight: '700' },
  empty:           { alignItems: 'center', padding: 60 },
  emptyText:       { color: '#5a7a9a', fontSize: 14 },
})
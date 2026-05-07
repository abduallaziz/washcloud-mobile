import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

const STATUS_CONFIG: Record<string, { label: string; color: string; emoji: string }> = {
  waiting:     { label: 'انتظار',    color: '#f0c040', emoji: '⏳' },
  in_progress: { label: 'جاري',      color: '#00d4ff', emoji: '🔄' },
  done:        { label: 'منتهي',     color: '#00e5a0', emoji: '✅' },
  cancelled:   { label: 'ملغي',      color: '#ff5566', emoji: '❌' },
}

interface QueueItem {
  id: string
  vehicle_plate: string
  status: string
  priority: number
  created_at: string
  orders?: { total: number; payment_method: string }
  workers?: { name: string }
}

export default function QueueScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [items,    setItems]    = useState<QueueItem[]>([])
  const [loading,  setLoading]  = useState(true)
  const [filter,   setFilter]   = useState('all')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadQueue(s.tenant_id)
    // Realtime
    const channel = supabase.channel('queue-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queue' }, () => loadQueue(s.tenant_id))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }

  async function loadQueue(tenant_id: string) {
    const { data } = await supabase
      .from('queue')
      .select('*, orders(total,payment_method), workers(name)')
      .eq('tenant_id', tenant_id)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
    setItems(data || [])
    setLoading(false)
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('queue').update({ status }).eq('id', id)
    if (session) loadQueue(session.tenant_id)
  }

  const filtered = filter === 'all' ? items : items.filter(i => i.status === filter)

  return (
    <View style={S.screen}>
      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>🚦 الطوابير</Text>
        <View style={S.countBadge}>
          <Text style={S.countText}>{items.filter(i => i.status === 'waiting').length} انتظار</Text>
        </View>
      </View>

      {/* Filter tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={S.filterRow}>
        {[
          { id: 'all',         label: 'الكل'    },
          { id: 'waiting',     label: '⏳ انتظار' },
          { id: 'in_progress', label: '🔄 جاري'  },
          { id: 'done',        label: '✅ منتهي'  },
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
          {filtered.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>🚦</Text>
              <Text style={S.emptyText}>لا توجد سيارات في الطابور</Text>
            </View>
          ) : filtered.map(item => {
            const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.waiting
            return (
              <View key={item.id} style={[S.card, { borderColor: st.color + '30' }]}>
                <View style={S.cardTop}>
                  <View style={[S.plateBox, { borderColor: st.color + '40', backgroundColor: st.color + '10' }]}>
                    <Text style={[S.plate, { color: st.color }]}>{item.vehicle_plate}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={[S.statusBadge, { backgroundColor: st.color + '15', borderColor: st.color + '30' }]}>
                      <Text style={[S.statusText, { color: st.color }]}>{st.emoji} {st.label}</Text>
                    </View>
                    {item.workers?.name && (
                      <Text style={S.workerText}>👷 {item.workers.name}</Text>
                    )}
                    {item.orders?.total && (
                      <Text style={S.totalText}>💰 {item.orders.total.toFixed(0)} ر.س</Text>
                    )}
                  </View>
                  <Text style={S.timeText}>
                    {new Date(item.created_at).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>

                {/* Actions */}
                {item.status === 'waiting' && (
                  <View style={S.actionRow}>
                    <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(0,212,255,0.3)', backgroundColor: 'rgba(0,212,255,0.1)' }]}
                      onPress={() => updateStatus(item.id, 'in_progress')}>
                      <Text style={[S.actionBtnText, { color: '#00d4ff' }]}>🔄 بدء</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(255,85,102,0.3)', backgroundColor: 'rgba(255,85,102,0.1)' }]}
                      onPress={() => updateStatus(item.id, 'cancelled')}>
                      <Text style={[S.actionBtnText, { color: '#ff5566' }]}>❌ إلغاء</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {item.status === 'in_progress' && (
                  <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(0,229,160,0.3)', backgroundColor: 'rgba(0,229,160,0.1)', marginTop: 10 }]}
                    onPress={() => updateStatus(item.id, 'done')}>
                    <Text style={[S.actionBtnText, { color: '#00e5a0' }]}>✅ تم الانتهاء</Text>
                  </TouchableOpacity>
                )}
              </View>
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
  countBadge:      { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20, backgroundColor: 'rgba(240,192,64,0.15)', borderWidth: 1, borderColor: 'rgba(240,192,64,0.3)' },
  countText:       { fontSize: 11, fontWeight: '700', color: '#f0c040' },
  filterRow:       { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1a2d4a' },
  filterTab:       { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  filterTabActive: { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' },
  filterTabText:   { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  card:            { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1 },
  cardTop:         { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plateBox:        { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', minWidth: 90 },
  plate:           { fontSize: 16, fontWeight: '900', letterSpacing: 2 },
  statusBadge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, alignSelf: 'flex-start', marginBottom: 4 },
  statusText:      { fontSize: 11, fontWeight: '700' },
  workerText:      { fontSize: 11, color: '#5a7a9a' },
  totalText:       { fontSize: 11, color: '#00e5a0', fontWeight: '700' },
  timeText:        { fontSize: 11, color: '#5a7a9a' },
  actionRow:       { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionBtn:       { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  actionBtnText:   { fontSize: 12, fontWeight: '700' },
  empty:           { alignItems: 'center', padding: 60 },
  emptyText:       { color: '#5a7a9a', fontSize: 14 },
})
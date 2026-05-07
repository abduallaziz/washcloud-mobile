 import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Customer {
  id: string
  name: string
  phone: string
  loyalty_points: number
  notes: string
  created_at: string
  _vehicles?: { plate: string; type: string }[]
  _orders?:   { total: number }[]
}

export default function CustomersScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [customers,setCustomers]= useState<Customer[]>([])
  const [loading,  setLoading]  = useState(true)
  const [search,   setSearch]   = useState('')
  const [selected, setSelected] = useState<Customer | null>(null)
  const [showModal,setShowModal]= useState(false)

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadCustomers(s.tenant_id)
  }

  async function loadCustomers(tenant_id: string) {
    const { data } = await supabase
      .from('customers')
      .select('*')
      .eq('tenant_id', tenant_id)
      .order('created_at', { ascending: false })

    if (!data) { setLoading(false); return }

    const enriched = await Promise.all(data.map(async c => {
      const [vR, oR] = await Promise.all([
        supabase.from('vehicles').select('plate,type').eq('customer_id', c.id),
        supabase.from('orders').select('total').eq('customer_id', c.id),
      ])
      return { ...c, _vehicles: vR.data || [], _orders: oR.data || [] }
    }))

    setCustomers(enriched)
    setLoading(false)
  }

  function openCustomer(c: Customer) {
    setSelected(c)
    setShowModal(true)
  }

  const filtered = customers.filter(c => {
    if (!search) return true
    const s = search.toLowerCase()
    return c.name?.toLowerCase().includes(s) || c.phone?.includes(s)
  })

  const fmt = (n: number) => n.toLocaleString('ar-SA', { maximumFractionDigits: 0 })

  return (
    <View style={S.screen}>
      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>👥 العملاء</Text>
        <View style={S.countBadge}>
          <Text style={S.countBadgeText}>{customers.length}</Text>
        </View>
      </View>

      <View style={{ padding: 14, paddingBottom: 0 }}>
        <TextInput style={S.searchInput} placeholder="🔍 ابحث بالاسم أو الجوال"
          placeholderTextColor="#5a7a9a" value={search} onChangeText={setSearch} />
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Text style={S.countText}>{filtered.length} عميل</Text>
          {filtered.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>👥</Text>
              <Text style={S.emptyText}>لا يوجد عملاء</Text>
            </View>
          ) : filtered.map(c => {
            const totalRevenue = c._orders?.reduce((s, o) => s + (o.total || 0), 0) || 0
            return (
              <TouchableOpacity key={c.id} onPress={() => openCustomer(c)} style={S.card}>
                <View style={S.cardTop}>
                  <View style={S.avatar}>
                    <Text style={S.avatarText}>{c.name?.charAt(0) || '؟'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.name}>{c.name || 'زائر'}</Text>
                    <Text style={S.phone}>📞 {c.phone}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      {c._vehicles?.slice(0, 2).map((v, i) => (
                        <View key={i} style={S.plateBadge}>
                          <Text style={S.plateText}>🚗 {v.plate}</Text>
                        </View>
                      ))}
                      {(c._vehicles?.length || 0) > 2 && (
                        <View style={S.plateBadge}>
                          <Text style={S.plateText}>+{(c._vehicles?.length || 0) - 2}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={S.revenue}>{fmt(totalRevenue)} ر.س</Text>
                    <Text style={S.orders}>{c._orders?.length || 0} طلب</Text>
                    {c.loyalty_points > 0 && (
                      <Text style={S.points}>⭐ {c.loyalty_points}</Text>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      )}

      {/* Customer Detail Modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <ScrollView>
            <View style={S.modalBox}>
              {selected && (
                <>
                  <View style={{ alignItems: 'center', marginBottom: 20 }}>
                    <View style={[S.avatar, { width: 64, height: 64, borderRadius: 20 }]}>
                      <Text style={[S.avatarText, { fontSize: 28 }]}>{selected.name?.charAt(0) || '؟'}</Text>
                    </View>
                    <Text style={S.modalName}>{selected.name || 'زائر'}</Text>
                    <Text style={S.modalPhone}>📞 {selected.phone}</Text>
                    {selected.loyalty_points > 0 && (
                      <View style={S.pointsBadge}>
                        <Text style={S.pointsBadgeText}>⭐ {selected.loyalty_points} نقطة</Text>
                      </View>
                    )}
                  </View>

                  {/* Stats */}
                  <View style={S.modalStats}>
                    {[
                      { l: 'الطلبات',    v: selected._orders?.length || 0,                                   color: '#00d4ff' },
                      { l: 'الإيرادات',  v: `${fmt(selected._orders?.reduce((s,o)=>s+(o.total||0),0)||0)} ر.س`, color: '#00e5a0' },
                      { l: 'السيارات',   v: selected._vehicles?.length || 0,                                  color: '#a78bfa' },
                    ].map((s, i) => (
                      <View key={i} style={S.modalStat}>
                        <Text style={[S.modalStatVal, { color: s.color }]}>{s.v}</Text>
                        <Text style={S.modalStatLabel}>{s.l}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Vehicles */}
                  {(selected._vehicles?.length || 0) > 0 && (
                    <View style={S.section}>
                      <Text style={S.sectionTitle}>🚗 السيارات</Text>
                      {selected._vehicles?.map((v, i) => (
                        <View key={i} style={S.vehicleRow}>
                          <Text style={S.vehiclePlate}>{v.plate}</Text>
                          <Text style={S.vehicleType}>{v.type}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {selected.notes && (
                    <View style={S.section}>
                      <Text style={S.sectionTitle}>📝 ملاحظات</Text>
                      <Text style={S.notes}>{selected.notes}</Text>
                    </View>
                  )}

                  <Text style={S.joinDate}>
                    📅 عميل منذ {new Date(selected.created_at).toLocaleDateString('ar-SA')}
                  </Text>

                  <TouchableOpacity style={S.closeBtn} onPress={() => setShowModal(false)}>
                    <Text style={S.closeBtnText}>إغلاق</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

const S = StyleSheet.create({
  screen:          { flex: 1, backgroundColor: '#060d1a' },
  header:          { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:         { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:     { color: '#8aaac8', fontSize: 18 },
  headerTitle:     { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  countBadge:      { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)' },
  countBadgeText:  { fontSize: 11, fontWeight: '700', color: '#00d4ff' },
  searchInput:     { backgroundColor: '#0b1528', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 10, color: '#ddeeff', fontSize: 13, textAlign: 'right' },
  countText:       { fontSize: 11, color: '#5a7a9a', marginBottom: 10 },
  card:            { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#1a2d4a' },
  cardTop:         { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar:          { width: 44, height: 44, borderRadius: 13, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1.5, borderColor: 'rgba(0,212,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  avatarText:      { fontSize: 18, fontWeight: '900', color: '#00d4ff' },
  name:            { fontSize: 14, fontWeight: '700', color: '#ddeeff', marginBottom: 2 },
  phone:           { fontSize: 12, color: '#5a7a9a', marginBottom: 4 },
  plateBadge:      { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)' },
  plateText:       { fontSize: 10, color: '#00d4ff', fontWeight: '700' },
  revenue:         { fontSize: 14, fontWeight: '900', color: '#00e5a0', marginBottom: 2 },
  orders:          { fontSize: 11, color: '#5a7a9a' },
  points:          { fontSize: 11, color: '#f0c040', fontWeight: '700', marginTop: 2 },
  empty:           { alignItems: 'center', padding: 60 },
  emptyText:       { color: '#5a7a9a', fontSize: 14 },
  modalOverlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  modalBox:        { backgroundColor: '#0b1528', margin: 16, marginTop: 60, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalName:       { fontSize: 20, fontWeight: '900', color: '#ddeeff', marginTop: 12, marginBottom: 4 },
  modalPhone:      { fontSize: 13, color: '#5a7a9a', marginBottom: 8 },
  pointsBadge:     { paddingHorizontal: 14, paddingVertical: 5, borderRadius: 20, backgroundColor: 'rgba(240,192,64,0.15)', borderWidth: 1, borderColor: 'rgba(240,192,64,0.3)' },
  pointsBadgeText: { fontSize: 12, fontWeight: '700', color: '#f0c040' },
  modalStats:      { flexDirection: 'row', gap: 8, marginBottom: 16 },
  modalStat:       { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 12, padding: 12, alignItems: 'center' },
  modalStatVal:    { fontSize: 18, fontWeight: '900', marginBottom: 2 },
  modalStatLabel:  { fontSize: 10, color: '#5a7a9a' },
  section:         { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#1a2d4a' },
  sectionTitle:    { fontSize: 12, fontWeight: '700', color: '#5a7a9a', marginBottom: 10 },
  vehicleRow:      { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#1a2d4a' },
  vehiclePlate:    { fontSize: 14, fontWeight: '800', color: '#00d4ff', letterSpacing: 2 },
  vehicleType:     { fontSize: 12, color: '#5a7a9a' },
  notes:           { fontSize: 13, color: '#8aaac8', lineHeight: 20 },
  joinDate:        { fontSize: 11, color: '#3a5a7a', textAlign: 'center', marginBottom: 16 },
  closeBtn:        { padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  closeBtnText:    { fontSize: 14, fontWeight: '700', color: '#5a7a9a' },
})
import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Branch {
  id: string
  name: string
  city: string
  phone: string
  active: boolean
}

export default function BranchesScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showModal,setShowModal]= useState(false)
  const [selected, setSelected] = useState<Branch | null>(null)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')
  const [isNew,    setIsNew]    = useState(false)

  const [name,  setName]  = useState('')
  const [city,  setCity]  = useState('')
  const [phone, setPhone] = useState('')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadBranches(s.tenant_id)
  }

  async function loadBranches(tenant_id: string) {
    const { data } = await supabase
      .from('branches').select('*')
      .eq('tenant_id', tenant_id)
      .order('name')
    setBranches(data || [])
    setLoading(false)
  }

  function openNew() {
    setSelected(null); setName(''); setCity(''); setPhone('')
    setIsNew(true); setShowModal(true)
  }

  function openEdit(b: Branch) {
    setSelected(b); setName(b.name); setCity(b.city || ''); setPhone(b.phone || '')
    setIsNew(false); setShowModal(true)
  }

  async function saveBranch() {
    if (!name.trim()) { showToastMsg('⚠️ اسم الفرع إجباري'); return }
    setSaving(true)

    const data = { name: name.trim(), city, phone, tenant_id: session.tenant_id, active: true }

    if (isNew) {
      const { error } = await supabase.from('branches').insert(data)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    } else {
      const { error } = await supabase.from('branches').update({ name, city, phone }).eq('id', selected!.id)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    }

    setSaving(false); setShowModal(false)
    showToastMsg(isNew ? '✅ تم إضافة الفرع' : '✅ تم تعديل الفرع')
    loadBranches(session.tenant_id)
  }

  async function toggleActive(b: Branch) {
    await supabase.from('branches').update({ active: !b.active }).eq('id', b.id)
    showToastMsg(b.active ? '🔴 تم تعطيل الفرع' : '🟢 تم تفعيل الفرع')
    loadBranches(session.tenant_id)
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>🏢 الفروع</Text>
        <TouchableOpacity style={S.addBtn} onPress={openNew}>
          <Text style={S.addBtnText}>+ إضافة</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Text style={S.countText}>{branches.length} فرع</Text>

          {branches.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>🏢</Text>
              <Text style={S.emptyText}>لا توجد فروع — أضف فرع جديد</Text>
            </View>
          ) : branches.map(b => (
            <View key={b.id} style={[S.card, !b.active && { opacity: 0.5 }]}>
              <View style={S.cardTop}>
                <View style={S.branchIcon}>
                  <Text style={{ fontSize: 24 }}>🏢</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={S.branchName}>{b.name}</Text>
                  {b.city  && <Text style={S.branchInfo}>📍 {b.city}</Text>}
                  {b.phone && <Text style={S.branchInfo}>📞 {b.phone}</Text>}
                </View>
                <View style={[S.statusBadge, {
                  backgroundColor: b.active ? 'rgba(0,229,160,0.15)' : 'rgba(255,85,102,0.15)',
                  borderColor:     b.active ? 'rgba(0,229,160,0.3)'  : 'rgba(255,85,102,0.3)',
                }]}>
                  <Text style={[S.statusText, { color: b.active ? '#00e5a0' : '#ff5566' }]}>
                    {b.active ? '✅ نشط' : '🔴 معطل'}
                  </Text>
                </View>
              </View>
              <View style={S.actionRow}>
                <TouchableOpacity style={S.actionBtn} onPress={() => openEdit(b)}>
                  <Text style={[S.actionBtnText, { color: '#00d4ff' }]}>✏️ تعديل</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[S.actionBtn, {
                  borderColor: b.active ? 'rgba(255,85,102,0.2)' : 'rgba(0,229,160,0.2)',
                  backgroundColor: b.active ? 'rgba(255,85,102,0.08)' : 'rgba(0,229,160,0.08)',
                }]} onPress={() => toggleActive(b)}>
                  <Text style={[S.actionBtnText, { color: b.active ? '#ff5566' : '#00e5a0' }]}>
                    {b.active ? '🔴 تعطيل' : '🟢 تفعيل'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <View style={S.modalBox}>
            <Text style={S.modalTitle}>{isNew ? '➕ فرع جديد' : '✏️ تعديل فرع'}</Text>

            <Text style={S.fieldLabel}>اسم الفرع *</Text>
            <TextInput style={S.input} placeholder="فرع الرياض" placeholderTextColor="#5a7a9a"
              value={name} onChangeText={setName} />

            <Text style={S.fieldLabel}>المدينة</Text>
            <TextInput style={S.input} placeholder="الرياض" placeholderTextColor="#5a7a9a"
              value={city} onChangeText={setCity} />

            <Text style={S.fieldLabel}>رقم الجوال</Text>
            <TextInput style={S.input} placeholder="05XXXXXXXX" placeholderTextColor="#5a7a9a"
              value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={S.cancelBtn} onPress={() => setShowModal(false)}>
                <Text style={S.cancelBtnText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity style={S.saveBtn} onPress={saveBranch} disabled={saving}>
                {saving ? <ActivityIndicator color="#000" /> : <Text style={S.saveBtnText}>💾 حفظ</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const S = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: '#060d1a' },
  header:       { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:      { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:  { color: '#8aaac8', fontSize: 18 },
  headerTitle:  { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  addBtn:       { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)' },
  addBtnText:   { fontSize: 12, fontWeight: '700', color: '#00d4ff' },
  countText:    { fontSize: 11, color: '#5a7a9a', marginBottom: 10 },
  card:         { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#1a2d4a' },
  cardTop:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  branchIcon:   { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(0,212,255,0.1)', borderWidth: 1.5, borderColor: 'rgba(0,212,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  branchName:   { fontSize: 15, fontWeight: '800', color: '#ddeeff', marginBottom: 4 },
  branchInfo:   { fontSize: 12, color: '#5a7a9a', marginBottom: 2 },
  statusBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText:   { fontSize: 11, fontWeight: '700' },
  actionRow:    { flexDirection: 'row', gap: 6 },
  actionBtn:    { flex: 1, padding: 9, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', alignItems: 'center' },
  actionBtnText:{ fontSize: 11, fontWeight: '700' },
  empty:        { alignItems: 'center', padding: 60 },
  emptyText:    { color: '#5a7a9a', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalBox:     { backgroundColor: '#0b1528', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalTitle:   { fontSize: 16, fontWeight: '900', color: '#ddeeff', textAlign: 'center', marginBottom: 16 },
  fieldLabel:   { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:        { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  cancelBtn:    { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  cancelBtnText:{ fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  saveBtn:      { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#00d4ff', alignItems: 'center' },
  saveBtnText:  { fontSize: 14, fontWeight: '900', color: '#000' },
  toast:        { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:    { fontSize: 13, fontWeight: '700', color: '#fff' },
})
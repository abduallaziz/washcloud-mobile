import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Worker {
  id: string
  name: string
  busy: boolean
  jobs_done: number
  active: boolean
  branch_id?: string
}

export default function WorkersScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [workers,  setWorkers]  = useState<Worker[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showModal,setShowModal]= useState(false)
  const [selected, setSelected] = useState<Worker | null>(null)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')
  const [isNew,    setIsNew]    = useState(false)

  // Form
  const [name, setName] = useState('')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadWorkers(s.tenant_id)

    // Realtime
    const channel = supabase.channel('workers-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workers' }, () => loadWorkers(s.tenant_id))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }

  async function loadWorkers(tenant_id: string) {
    const { data } = await supabase
      .from('workers').select('*')
      .eq('tenant_id', tenant_id)
      .order('name')
    setWorkers(data || [])
    setLoading(false)
  }

  function openNew() {
    setSelected(null); setName(''); setIsNew(true); setShowModal(true)
  }

  function openEdit(w: Worker) {
    setSelected(w); setName(w.name); setIsNew(false); setShowModal(true)
  }

  async function saveWorker() {
    if (!name.trim()) { showToastMsg('⚠️ اسم العامل إجباري'); return }
    setSaving(true)

    if (isNew) {
      const { error } = await supabase.from('workers').insert({
        tenant_id: session.tenant_id,
        name: name.trim(),
        busy: false,
        jobs_done: 0,
        active: true,
      })
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    } else {
      const { error } = await supabase.from('workers').update({ name: name.trim() }).eq('id', selected!.id)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    }

    setSaving(false); setShowModal(false)
    showToastMsg(isNew ? '✅ تم إضافة العامل' : '✅ تم تعديل العامل')
    loadWorkers(session.tenant_id)
  }

  async function toggleActive(w: Worker) {
    await supabase.from('workers').update({ active: !w.active }).eq('id', w.id)
    showToastMsg(w.active ? '🔴 تم تعطيل العامل' : '🟢 تم تفعيل العامل')
    loadWorkers(session.tenant_id)
  }

  async function toggleBusy(w: Worker) {
    await supabase.from('workers').update({ busy: !w.busy }).eq('id', w.id)
    loadWorkers(session.tenant_id)
  }

  async function resetJobs(w: Worker) {
    await supabase.from('workers').update({ jobs_done: 0 }).eq('id', w.id)
    showToastMsg('🔄 تم إعادة تصفير الطلبات')
    loadWorkers(session.tenant_id)
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const activeWorkers = workers.filter(w => w.active)
  const busyCount     = activeWorkers.filter(w => w.busy).length
  const freeCount     = activeWorkers.filter(w => !w.busy).length

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>👷 العمال</Text>
        <TouchableOpacity style={S.addBtn} onPress={openNew}>
          <Text style={S.addBtnText}>+ إضافة</Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={S.statsRow}>
        <View style={[S.statCard, { borderColor: 'rgba(0,212,255,0.2)' }]}>
          <Text style={[S.statValue, { color: '#00d4ff' }]}>{activeWorkers.length}</Text>
          <Text style={S.statLabel}>إجمالي العمال</Text>
        </View>
        <View style={[S.statCard, { borderColor: 'rgba(0,229,160,0.2)' }]}>
          <Text style={[S.statValue, { color: '#00e5a0' }]}>{freeCount}</Text>
          <Text style={S.statLabel}>فاضي</Text>
        </View>
        <View style={[S.statCard, { borderColor: 'rgba(240,192,64,0.2)' }]}>
          <Text style={[S.statValue, { color: '#f0c040' }]}>{busyCount}</Text>
          <Text style={S.statLabel}>مشغول</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {workers.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>👷</Text>
              <Text style={S.emptyText}>لا يوجد عمال — أضف عامل جديد</Text>
            </View>
          ) : workers.map(w => (
            <View key={w.id} style={[S.card, !w.active && { opacity: 0.5 }, { borderColor: w.busy ? 'rgba(240,192,64,0.3)' : 'rgba(0,229,160,0.2)' }]}>
              <View style={S.cardTop}>
                <View style={[S.avatar, { backgroundColor: w.busy ? 'rgba(240,192,64,0.15)' : 'rgba(0,229,160,0.15)', borderColor: w.busy ? 'rgba(240,192,64,0.3)' : 'rgba(0,229,160,0.3)' }]}>
                  <Text style={{ fontSize: 22 }}>👷</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={S.workerName}>{w.name}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <View style={[S.statusBadge, { backgroundColor: w.busy ? 'rgba(240,192,64,0.15)' : 'rgba(0,229,160,0.15)', borderColor: w.busy ? 'rgba(240,192,64,0.3)' : 'rgba(0,229,160,0.3)' }]}>
                      <Text style={[S.statusText, { color: w.busy ? '#f0c040' : '#00e5a0' }]}>
                        {w.busy ? '🔄 مشغول' : '✅ فاضي'}
                      </Text>
                    </View>
                    <View style={S.jobsBadge}>
                      <Text style={S.jobsText}>🛒 {w.jobs_done} طلب</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity onPress={() => toggleBusy(w)}
                  style={[S.busyBtn, { backgroundColor: w.busy ? 'rgba(0,229,160,0.1)' : 'rgba(240,192,64,0.1)', borderColor: w.busy ? 'rgba(0,229,160,0.3)' : 'rgba(240,192,64,0.3)' }]}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: w.busy ? '#00e5a0' : '#f0c040' }}>
                    {w.busy ? 'فراغ' : 'شغل'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={S.actionRow}>
                <TouchableOpacity style={S.actionBtn} onPress={() => openEdit(w)}>
                  <Text style={[S.actionBtnText, { color: '#00d4ff' }]}>✏️ تعديل</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(167,139,250,0.2)', backgroundColor: 'rgba(167,139,250,0.08)' }]}
                  onPress={() => resetJobs(w)}>
                  <Text style={[S.actionBtnText, { color: '#a78bfa' }]}>🔄 تصفير</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[S.actionBtn, {
                  borderColor: w.active ? 'rgba(255,85,102,0.2)' : 'rgba(0,229,160,0.2)',
                  backgroundColor: w.active ? 'rgba(255,85,102,0.08)' : 'rgba(0,229,160,0.08)'
                }]} onPress={() => toggleActive(w)}>
                  <Text style={[S.actionBtnText, { color: w.active ? '#ff5566' : '#00e5a0' }]}>
                    {w.active ? '🔴 تعطيل' : '🟢 تفعيل'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <View style={S.modalBox}>
            <Text style={S.modalTitle}>{isNew ? '➕ عامل جديد' : '✏️ تعديل عامل'}</Text>
            <Text style={S.fieldLabel}>اسم العامل *</Text>
            <TextInput style={S.input} placeholder="محمد العمري" placeholderTextColor="#5a7a9a"
              value={name} onChangeText={setName} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={S.cancelBtn} onPress={() => setShowModal(false)}>
                <Text style={S.cancelBtnText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity style={S.saveBtn} onPress={saveWorker} disabled={saving}>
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
  addBtn:       { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,229,160,0.15)', borderWidth: 1, borderColor: 'rgba(0,229,160,0.3)' },
  addBtnText:   { fontSize: 12, fontWeight: '700', color: '#00e5a0' },
  statsRow:     { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 0 },
  statCard:     { flex: 1, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 14, padding: 12, borderWidth: 1, alignItems: 'center' },
  statValue:    { fontSize: 20, fontWeight: '900', marginBottom: 2 },
  statLabel:    { fontSize: 10, color: '#5a7a9a' },
  card:         { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1 },
  cardTop:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar:       { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  workerName:   { fontSize: 15, fontWeight: '800', color: '#ddeeff' },
  statusBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText:   { fontSize: 11, fontWeight: '700' },
  jobsBadge:    { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)' },
  jobsText:     { fontSize: 11, color: '#00d4ff', fontWeight: '700' },
  busyBtn:      { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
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
  saveBtn:      { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#00e5a0', alignItems: 'center' },
  saveBtnText:  { fontSize: 14, fontWeight: '900', color: '#000' },
  toast:        { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:    { fontSize: 13, fontWeight: '700', color: '#fff' },
})
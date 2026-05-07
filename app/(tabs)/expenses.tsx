import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Expense {
  id: string
  title: string
  amount: number
  category: string
  notes: string
  date: string
}

const CATEGORIES = ['عام', 'رواتب', 'إيجار', 'مواد تنظيف', 'صيانة', 'كهرباء', 'ماء', 'وقود', 'أخرى']

const CAT_COLORS: Record<string, string> = {
  'عام':          '#8aaac8',
  'رواتب':        '#00e5a0',
  'إيجار':        '#a78bfa',
  'مواد تنظيف':   '#00d4ff',
  'صيانة':        '#f0c040',
  'كهرباء':       '#ff9500',
  'ماء':          '#00b4d8',
  'وقود':         '#ff5566',
  'أخرى':         '#5a7a9a',
}

export default function ExpensesScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showModal,setShowModal]= useState(false)
  const [selected, setSelected] = useState<Expense | null>(null)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')
  const [isNew,    setIsNew]    = useState(false)
  const [filter,   setFilter]   = useState('الكل')

  // Form
  const [title,    setTitle]    = useState('')
  const [amount,   setAmount]   = useState('')
  const [category, setCategory] = useState('عام')
  const [notes,    setNotes]    = useState('')
  const [date,     setDate]     = useState(new Date().toISOString().slice(0, 10))

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadExpenses(s.tenant_id)
  }

  async function loadExpenses(tenant_id: string) {
    const { data } = await supabase
      .from('expenses').select('*')
      .eq('tenant_id', tenant_id)
      .order('date', { ascending: false })
    setExpenses(data || [])
    setLoading(false)
  }

  function openNew() {
    setSelected(null); setTitle(''); setAmount(''); setCategory('عام')
    setNotes(''); setDate(new Date().toISOString().slice(0, 10))
    setIsNew(true); setShowModal(true)
  }

  function openEdit(e: Expense) {
    setSelected(e); setTitle(e.title); setAmount(String(e.amount))
    setCategory(e.category || 'عام'); setNotes(e.notes || '')
    setDate(e.date?.slice(0, 10) || new Date().toISOString().slice(0, 10))
    setIsNew(false); setShowModal(true)
  }

  async function saveExpense() {
    if (!title || !amount) { showToastMsg('⚠️ العنوان والمبلغ إجباريان'); return }
    setSaving(true)

    const data = {
      title, amount: Number(amount), category,
      notes, date, tenant_id: session.tenant_id,
    }

    if (isNew) {
      const { error } = await supabase.from('expenses').insert(data)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    } else {
      const { error } = await supabase.from('expenses').update(data).eq('id', selected!.id)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    }

    setSaving(false); setShowModal(false)
    showToastMsg(isNew ? '✅ تم إضافة المصروف' : '✅ تم تعديل المصروف')
    loadExpenses(session.tenant_id)
  }

  async function deleteExpense(e: Expense) {
    await supabase.from('expenses').delete().eq('id', e.id)
    showToastMsg('🗑️ تم حذف المصروف')
    loadExpenses(session.tenant_id)
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const fmt = (n: number) => n.toLocaleString('ar-SA', { maximumFractionDigits: 0 })

  const filtered = filter === 'الكل' ? expenses : expenses.filter(e => e.category === filter)
  const totalAmount = filtered.reduce((s, e) => s + (e.amount || 0), 0)

  // Today & month stats
  const today      = new Date().toISOString().slice(0, 10)
  const thisMonth  = new Date().toISOString().slice(0, 7)
  const todayTotal = expenses.filter(e => e.date?.startsWith(today)).reduce((s, e) => s + (e.amount || 0), 0)
  const monthTotal = expenses.filter(e => e.date?.startsWith(thisMonth)).reduce((s, e) => s + (e.amount || 0), 0)

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>💸 المصاريف</Text>
        <TouchableOpacity style={S.addBtn} onPress={openNew}>
          <Text style={S.addBtnText}>+ إضافة</Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={S.statsRow}>
        <View style={[S.statCard, { borderColor: 'rgba(255,85,102,0.2)' }]}>
          <Text style={[S.statValue, { color: '#ff5566' }]}>{fmt(todayTotal)} ر.س</Text>
          <Text style={S.statLabel}>مصاريف اليوم</Text>
        </View>
        <View style={[S.statCard, { borderColor: 'rgba(240,192,64,0.2)' }]}>
          <Text style={[S.statValue, { color: '#f0c040' }]}>{fmt(monthTotal)} ر.س</Text>
          <Text style={S.statLabel}>مصاريف الشهر</Text>
        </View>
      </View>

      {/* Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={S.filterRow}>
        {['الكل', ...CATEGORIES].map(c => (
          <TouchableOpacity key={c} onPress={() => setFilter(c)}
            style={[S.filterTab, filter === c && S.filterTabActive]}>
            <Text style={[S.filterTabText, filter === c && { color: '#00d4ff' }]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <View style={S.totalBar}>
            <Text style={S.totalBarLabel}>إجمالي المعروض</Text>
            <Text style={S.totalBarValue}>{fmt(totalAmount)} ر.س</Text>
          </View>

          {filtered.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>💸</Text>
              <Text style={S.emptyText}>لا توجد مصاريف</Text>
            </View>
          ) : filtered.map(e => {
            const color = CAT_COLORS[e.category] || '#8aaac8'
            return (
              <View key={e.id} style={[S.card, { borderColor: color + '25' }]}>
                <View style={S.cardTop}>
                  <View style={[S.catIcon, { backgroundColor: color + '15', borderColor: color + '30' }]}>
                    <Text style={{ fontSize: 18 }}>💸</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.expTitle}>{e.title}</Text>
                    <View style={[S.catBadge, { backgroundColor: color + '15', borderColor: color + '25' }]}>
                      <Text style={[S.catBadgeText, { color }]}>{e.category}</Text>
                    </View>
                    {e.notes ? <Text style={S.expNotes}>{e.notes}</Text> : null}
                    <Text style={S.expDate}>📅 {e.date?.slice(0, 10)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[S.expAmount, { color }]}>{fmt(e.amount)} ر.س</Text>
                    <View style={S.expActions}>
                      <TouchableOpacity onPress={() => openEdit(e)} style={S.iconBtn}>
                        <Text style={{ fontSize: 14 }}>✏️</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteExpense(e)} style={S.iconBtn}>
                        <Text style={{ fontSize: 14 }}>🗑️</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )
          })}
        </ScrollView>
      )}

      {/* Modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <ScrollView>
            <View style={S.modalBox}>
              <Text style={S.modalTitle}>{isNew ? '➕ مصروف جديد' : '✏️ تعديل مصروف'}</Text>

              <Text style={S.fieldLabel}>العنوان *</Text>
              <TextInput style={S.input} placeholder="شراء مواد تنظيف" placeholderTextColor="#5a7a9a"
                value={title} onChangeText={setTitle} />

              <Text style={S.fieldLabel}>المبلغ (ر.س) *</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="500" placeholderTextColor="#5a7a9a"
                value={amount} onChangeText={setAmount} keyboardType="numeric" />

              <Text style={S.fieldLabel}>الفئة</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {CATEGORIES.map(c => (
                  <TouchableOpacity key={c} onPress={() => setCategory(c)}
                    style={[S.optionBtn, category === c && { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' }]}>
                    <Text style={[S.optionBtnText, category === c && { color: '#00d4ff' }]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={S.fieldLabel}>التاريخ</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="YYYY-MM-DD"
                placeholderTextColor="#5a7a9a" value={date} onChangeText={setDate} />

              <Text style={S.fieldLabel}>ملاحظات</Text>
              <TextInput style={[S.input, { height: 80, textAlignVertical: 'top' }]}
                placeholder="ملاحظات إضافية..." placeholderTextColor="#5a7a9a"
                value={notes} onChangeText={setNotes} multiline />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity style={S.cancelBtn} onPress={() => setShowModal(false)}>
                  <Text style={S.cancelBtnText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity style={S.saveBtn} onPress={saveExpense} disabled={saving}>
                  {saving ? <ActivityIndicator color="#000" /> : <Text style={S.saveBtnText}>💾 حفظ</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

const S = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#060d1a' },
  header:        { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:       { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:   { color: '#8aaac8', fontSize: 18 },
  headerTitle:   { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  addBtn:        { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(255,85,102,0.15)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.3)' },
  addBtnText:    { fontSize: 12, fontWeight: '700', color: '#ff5566' },
  statsRow:      { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 0 },
  statCard:      { flex: 1, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 14, padding: 12, borderWidth: 1, alignItems: 'center' },
  statValue:     { fontSize: 18, fontWeight: '900', marginBottom: 2 },
  statLabel:     { fontSize: 10, color: '#5a7a9a' },
  filterRow:     { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1a2d4a' },
  filterTab:     { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  filterTabActive:{ backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' },
  filterTabText: { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  totalBar:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#0b1528', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#1a2d4a' },
  totalBarLabel: { fontSize: 12, color: '#5a7a9a' },
  totalBarValue: { fontSize: 16, fontWeight: '900', color: '#ff5566' },
  card:          { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1 },
  cardTop:       { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  catIcon:       { width: 44, height: 44, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  expTitle:      { fontSize: 14, fontWeight: '700', color: '#ddeeff', marginBottom: 4 },
  catBadge:      { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, alignSelf: 'flex-start', marginBottom: 4 },
  catBadgeText:  { fontSize: 10, fontWeight: '700' },
  expNotes:      { fontSize: 11, color: '#5a7a9a', marginBottom: 2 },
  expDate:       { fontSize: 10, color: '#3a5a7a' },
  expAmount:     { fontSize: 16, fontWeight: '900', marginBottom: 8 },
  expActions:    { flexDirection: 'row', gap: 6 },
  iconBtn:       { width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.03)', alignItems: 'center', justifyContent: 'center' },
  empty:         { alignItems: 'center', padding: 60 },
  emptyText:     { color: '#5a7a9a', fontSize: 14 },
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  modalBox:      { backgroundColor: '#0b1528', margin: 16, marginTop: 60, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalTitle:    { fontSize: 16, fontWeight: '900', color: '#ddeeff', textAlign: 'center', marginBottom: 20 },
  fieldLabel:    { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:         { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  optionBtn:     { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  optionBtnText: { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  cancelBtn:     { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  saveBtn:       { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#ff5566', alignItems: 'center' },
  saveBtnText:   { fontSize: 14, fontWeight: '900', color: '#fff' },
  toast:         { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:     { fontSize: 13, fontWeight: '700', color: '#fff' },
})
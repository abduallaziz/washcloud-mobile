import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Service {
  id: string
  name: string
  price: number
  category: string
  icon: string
  color: string
  active: boolean
}

export default function ServicesScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [services, setServices] = useState<Service[]>([])
  const [loading,  setLoading]  = useState(true)
  const [selected, setSelected] = useState<Service | null>(null)
  const [showModal,setShowModal]= useState(false)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')

  // Form
  const [name,     setName]     = useState('')
  const [price,    setPrice]    = useState('')
  const [category, setCategory] = useState('عام')
  const [icon,     setIcon]     = useState('🚗')
  const [color,    setColor]    = useState('#00d4ff')
  const [isNew,    setIsNew]    = useState(false)

  const ICONS   = ['🚗','🚙','🏎️','🚕','🚐','🚌','🛻','🚑','🧼','💦','✨','🪣','🧽','🔧','⚙️','💎']
  const COLORS  = ['#00d4ff','#00e5a0','#a78bfa','#f0c040','#ff5566','#00b4d8','#4a90d9','#ff9500']
  const CATS    = ['عام','غسيل خارجي','غسيل داخلي','تلميع','صيانة','إضافية']

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadServices(s.tenant_id)
  }

  async function loadServices(tenant_id: string) {
    const { data } = await supabase
      .from('services').select('*')
      .eq('tenant_id', tenant_id)
      .order('category').order('name')
    setServices(data || [])
    setLoading(false)
  }

  function openNew() {
    setSelected(null); setName(''); setPrice(''); setCategory('عام')
    setIcon('🚗'); setColor('#00d4ff'); setIsNew(true); setShowModal(true)
  }

  function openEdit(s: Service) {
    setSelected(s); setName(s.name); setPrice(String(s.price))
    setCategory(s.category || 'عام'); setIcon(s.icon || '🚗')
    setColor(s.color || '#00d4ff'); setIsNew(false); setShowModal(true)
  }

  async function saveService() {
    if (!name || !price) { showToast('⚠️ الاسم والسعر إجباريان'); return }
    setSaving(true)

    const data = {
      name, price: Number(price), category,
      icon, color, active: true,
      tenant_id: session.tenant_id,
    }

    if (isNew) {
      const { error } = await supabase.from('services').insert(data)
      if (error) { showToast(`❌ ${error.message}`); setSaving(false); return }
    } else {
      const { error } = await supabase.from('services').update(data).eq('id', selected!.id)
      if (error) { showToast(`❌ ${error.message}`); setSaving(false); return }
    }

    setSaving(false); setShowModal(false)
    showToast(isNew ? '✅ تم إضافة الخدمة' : '✅ تم تعديل الخدمة')
    loadServices(session.tenant_id)
  }

  async function toggleActive(s: Service) {
    await supabase.from('services').update({ active: !s.active }).eq('id', s.id)
    showToast(s.active ? '🔴 تم تعطيل الخدمة' : '🟢 تم تفعيل الخدمة')
    loadServices(session.tenant_id)
  }

  async function deleteService(s: Service) {
    await supabase.from('services').delete().eq('id', s.id)
    showToast('🗑️ تم حذف الخدمة')
    loadServices(session.tenant_id)
  }

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const categories = [...new Set(services.map(s => s.category || 'عام'))]

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>⚙️ الخدمات</Text>
        <TouchableOpacity style={S.addBtn} onPress={openNew}>
          <Text style={S.addBtnText}>+ إضافة</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {categories.map(cat => (
            <View key={cat} style={{ marginBottom: 20 }}>
              <Text style={S.catTitle}>{cat}</Text>
              {services.filter(s => (s.category || 'عام') === cat).map(svc => (
                <View key={svc.id} style={[S.card, !svc.active && { opacity: 0.5 }]}>
                  <View style={S.cardLeft}>
                    <View style={[S.iconBox, { backgroundColor: svc.color + '20', borderColor: svc.color + '40' }]}>
                      <Text style={{ fontSize: 22 }}>{svc.icon || '🚗'}</Text>
                    </View>
                    <View>
                      <Text style={S.svcName}>{svc.name}</Text>
                      <Text style={[S.svcPrice, { color: svc.color }]}>{svc.price} ر.س</Text>
                    </View>
                  </View>
                  <View style={S.cardActions}>
                    <TouchableOpacity style={S.actionBtn} onPress={() => openEdit(svc)}>
                      <Text style={S.actionBtnText}>✏️</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.actionBtn, { borderColor: svc.active ? 'rgba(255,85,102,0.3)' : 'rgba(0,229,160,0.3)' }]}
                      onPress={() => toggleActive(svc)}>
                      <Text style={{ fontSize: 14 }}>{svc.active ? '🔴' : '🟢'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(255,85,102,0.3)' }]}
                      onPress={() => deleteService(svc)}>
                      <Text style={{ fontSize: 14 }}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ))}

          {services.length === 0 && (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>⚙️</Text>
              <Text style={S.emptyText}>لا توجد خدمات — أضف خدمة جديدة</Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Add/Edit Modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <ScrollView>
            <View style={S.modalBox}>
              <Text style={S.modalTitle}>{isNew ? '➕ خدمة جديدة' : '✏️ تعديل خدمة'}</Text>

              <Text style={S.fieldLabel}>اسم الخدمة *</Text>
              <TextInput style={S.input} placeholder="غسيل خارجي" placeholderTextColor="#5a7a9a"
                value={name} onChangeText={setName} />

              <Text style={S.fieldLabel}>السعر (ر.س) *</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="50" placeholderTextColor="#5a7a9a"
                value={price} onChangeText={setPrice} keyboardType="numeric" />

              <Text style={S.fieldLabel}>الفئة</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {CATS.map(c => (
                  <TouchableOpacity key={c} onPress={() => setCategory(c)}
                    style={[S.optionBtn, category === c && { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' }]}>
                    <Text style={[S.optionBtnText, category === c && { color: '#00d4ff' }]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={S.fieldLabel}>الأيقونة</Text>
              <View style={S.iconsGrid}>
                {ICONS.map(ic => (
                  <TouchableOpacity key={ic} onPress={() => setIcon(ic)}
                    style={[S.iconOption, icon === ic && { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: '#00d4ff' }]}>
                    <Text style={{ fontSize: 22 }}>{ic}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={S.fieldLabel}>اللون</Text>
              <View style={S.colorsRow}>
                {COLORS.map(c => (
                  <TouchableOpacity key={c} onPress={() => setColor(c)}
                    style={[S.colorOption, { backgroundColor: c }, color === c && S.colorSelected]} />
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity style={S.cancelBtn} onPress={() => setShowModal(false)}>
                  <Text style={S.cancelBtnText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity style={S.saveBtn} onPress={saveService} disabled={saving}>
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
  screen:       { flex: 1, backgroundColor: '#060d1a' },
  header:       { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:      { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:  { color: '#8aaac8', fontSize: 18 },
  headerTitle:  { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  addBtn:       { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)' },
  addBtnText:   { fontSize: 12, fontWeight: '700', color: '#00d4ff' },
  catTitle:     { fontSize: 12, fontWeight: '700', color: '#5a7a9a', marginBottom: 10, letterSpacing: 1 },
  card:         { backgroundColor: '#0b1528', borderRadius: 14, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#1a2d4a', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardLeft:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox:      { width: 46, height: 46, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  svcName:      { fontSize: 14, fontWeight: '700', color: '#ddeeff', marginBottom: 2 },
  svcPrice:     { fontSize: 13, fontWeight: '900' },
  cardActions:  { flexDirection: 'row', gap: 6 },
  actionBtn:    { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.03)', alignItems: 'center', justifyContent: 'center' },
  actionBtnText:{ fontSize: 14 },
  empty:        { alignItems: 'center', padding: 60 },
  emptyText:    { color: '#5a7a9a', fontSize: 14, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  modalBox:     { backgroundColor: '#0b1528', margin: 16, marginTop: 60, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalTitle:   { fontSize: 16, fontWeight: '900', color: '#ddeeff', textAlign: 'center', marginBottom: 20 },
  fieldLabel:   { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:        { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  optionBtn:    { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  optionBtnText:{ fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  iconsGrid:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  iconOption:   { width: 44, height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: '#1a2d4a', alignItems: 'center', justifyContent: 'center' },
  colorsRow:    { flexDirection: 'row', gap: 8, marginBottom: 16 },
  colorOption:  { width: 32, height: 32, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  colorSelected:{ borderColor: '#fff', transform: [{ scale: 1.2 }] },
  cancelBtn:    { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  cancelBtnText:{ fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  saveBtn:      { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#00d4ff', alignItems: 'center' },
  saveBtnText:  { fontSize: 14, fontWeight: '900', color: '#000' },
  toast:        { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:    { fontSize: 13, fontWeight: '700', color: '#fff' },
})
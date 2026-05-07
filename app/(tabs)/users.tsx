import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, TextInput, Modal } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface User {
  id: string
  name: string
  username: string
  role: string
  active: boolean
  branch_id?: string
}

const ROLES = [
  { id: 'owner',   label: 'مالك',   color: '#f0c040', icon: '👑' },
  { id: 'manager', label: 'مشرف',   color: '#00d4ff', icon: '🔵' },
  { id: 'cashier', label: 'كاشير',  color: '#00e5a0', icon: '🟢' },
  { id: 'worker',  label: 'عامل',   color: '#8aaac8', icon: '🔧' },
]

export default function UsersScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [users,    setUsers]    = useState<User[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showModal,setShowModal]= useState(false)
  const [selected, setSelected] = useState<User | null>(null)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')
  const [isNew,    setIsNew]    = useState(false)

  const [name,     setName]     = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role,     setRole]     = useState('cashier')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadUsers(s.tenant_id)
  }

  async function loadUsers(tenant_id: string) {
    const { data } = await supabase
      .from('users').select('*')
      .eq('tenant_id', tenant_id)
      .order('role').order('name')
    setUsers(data || [])
    setLoading(false)
  }

  function openNew() {
    setSelected(null); setName(''); setUsername(''); setPassword(''); setRole('cashier')
    setIsNew(true); setShowModal(true)
  }

  function openEdit(u: User) {
    setSelected(u); setName(u.name); setUsername(u.username); setPassword('')
    setRole(u.role); setIsNew(false); setShowModal(true)
  }

  async function saveUser() {
    if (!name || !username) { showToastMsg('⚠️ الاسم واسم المستخدم إجباريان'); return }
    if (isNew && !password)  { showToastMsg('⚠️ كلمة المرور إجبارية للمستخدم الجديد'); return }
    setSaving(true)

    if (isNew) {
      const { error } = await supabase.from('users').insert({
        tenant_id: session.tenant_id,
        name, username, password_hash: password, role, active: true,
      })
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    } else {
      const updates: any = { name, username, role }
      if (password) updates.password_hash = password
      const { error } = await supabase.from('users').update(updates).eq('id', selected!.id)
      if (error) { showToastMsg(`❌ ${error.message}`); setSaving(false); return }
    }

    setSaving(false); setShowModal(false)
    showToastMsg(isNew ? '✅ تم إضافة المستخدم' : '✅ تم تعديل المستخدم')
    loadUsers(session.tenant_id)
  }

  async function toggleActive(u: User) {
    await supabase.from('users').update({ active: !u.active }).eq('id', u.id)
    showToastMsg(u.active ? '🔴 تم تعطيل المستخدم' : '🟢 تم تفعيل المستخدم')
    loadUsers(session.tenant_id)
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const getRoleInfo = (r: string) => ROLES.find(x => x.id === r) || ROLES[3]

  const groupedUsers = ROLES.map(r => ({
    ...r,
    users: users.filter(u => u.role === r.id)
  })).filter(g => g.users.length > 0)

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>👥 المستخدمين</Text>
        <TouchableOpacity style={S.addBtn} onPress={openNew}>
          <Text style={S.addBtnText}>+ إضافة</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Text style={S.countText}>{users.length} مستخدم</Text>

          {users.length === 0 ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>👥</Text>
              <Text style={S.emptyText}>لا يوجد مستخدمون</Text>
            </View>
          ) : groupedUsers.map(group => (
            <View key={group.id} style={{ marginBottom: 20 }}>
              <View style={S.groupHeader}>
                <Text style={{ fontSize: 16 }}>{group.icon}</Text>
                <Text style={[S.groupTitle, { color: group.color }]}>{group.label}</Text>
                <View style={[S.groupCount, { backgroundColor: group.color + '20', borderColor: group.color + '40' }]}>
                  <Text style={[S.groupCountText, { color: group.color }]}>{group.users.length}</Text>
                </View>
              </View>

              {group.users.map(u => (
                <View key={u.id} style={[S.card, !u.active && { opacity: 0.5 }]}>
                  <View style={S.cardTop}>
                    <View style={[S.avatar, { backgroundColor: group.color + '15', borderColor: group.color + '30' }]}>
                      <Text style={{ fontSize: 20 }}>{group.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={S.userName}>{u.name}</Text>
                      <Text style={S.userUsername}>@{u.username}</Text>
                    </View>
                    <View style={[S.statusBadge, {
                      backgroundColor: u.active ? 'rgba(0,229,160,0.15)' : 'rgba(255,85,102,0.15)',
                      borderColor:     u.active ? 'rgba(0,229,160,0.3)'  : 'rgba(255,85,102,0.3)',
                    }]}>
                      <Text style={[S.statusText, { color: u.active ? '#00e5a0' : '#ff5566' }]}>
                        {u.active ? 'نشط' : 'معطل'}
                      </Text>
                    </View>
                  </View>
                  <View style={S.actionRow}>
                    <TouchableOpacity style={S.actionBtn} onPress={() => openEdit(u)}>
                      <Text style={[S.actionBtnText, { color: '#00d4ff' }]}>✏️ تعديل</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.actionBtn, {
                      borderColor: u.active ? 'rgba(255,85,102,0.2)' : 'rgba(0,229,160,0.2)',
                      backgroundColor: u.active ? 'rgba(255,85,102,0.08)' : 'rgba(0,229,160,0.08)',
                    }]} onPress={() => toggleActive(u)}>
                      <Text style={[S.actionBtnText, { color: u.active ? '#ff5566' : '#00e5a0' }]}>
                        {u.active ? '🔴 تعطيل' : '🟢 تفعيل'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={S.modalOverlay}>
          <ScrollView>
            <View style={S.modalBox}>
              <Text style={S.modalTitle}>{isNew ? '➕ مستخدم جديد' : '✏️ تعديل مستخدم'}</Text>

              <Text style={S.fieldLabel}>الاسم *</Text>
              <TextInput style={S.input} placeholder="محمد العمري" placeholderTextColor="#5a7a9a"
                value={name} onChangeText={setName} />

              <Text style={S.fieldLabel}>اسم المستخدم *</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="mohammed" placeholderTextColor="#5a7a9a"
                value={username} onChangeText={setUsername} autoCapitalize="none" />

              <Text style={S.fieldLabel}>{isNew ? 'كلمة المرور *' : 'كلمة المرور الجديدة (اتركها فارغة للإبقاء)'}</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="••••••••" placeholderTextColor="#5a7a9a"
                value={password} onChangeText={setPassword} secureTextEntry />

              <Text style={S.fieldLabel}>الدور</Text>
              <View style={S.rolesGrid}>
                {ROLES.map(r => (
                  <TouchableOpacity key={r.id} onPress={() => setRole(r.id)}
                    style={[S.roleCard, role === r.id && { borderColor: r.color, backgroundColor: r.color + '15' }]}>
                    <Text style={{ fontSize: 20 }}>{r.icon}</Text>
                    <Text style={[S.roleLabel, role === r.id && { color: r.color }]}>{r.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity style={S.cancelBtn} onPress={() => setShowModal(false)}>
                  <Text style={S.cancelBtnText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity style={S.saveBtn} onPress={saveUser} disabled={saving}>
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
  screen:         { flex: 1, backgroundColor: '#060d1a' },
  header:         { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:        { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:    { color: '#8aaac8', fontSize: 18 },
  headerTitle:    { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  addBtn:         { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)' },
  addBtnText:     { fontSize: 12, fontWeight: '700', color: '#00d4ff' },
  countText:      { fontSize: 11, color: '#5a7a9a', marginBottom: 10 },
  groupHeader:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  groupTitle:     { fontSize: 14, fontWeight: '900', flex: 1 },
  groupCount:     { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  groupCountText: { fontSize: 11, fontWeight: '700' },
  card:           { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#1a2d4a' },
  cardTop:        { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar:         { width: 44, height: 44, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  userName:       { fontSize: 14, fontWeight: '700', color: '#ddeeff', marginBottom: 2 },
  userUsername:   { fontSize: 12, color: '#5a7a9a' },
  statusBadge:    { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText:     { fontSize: 10, fontWeight: '700' },
  actionRow:      { flexDirection: 'row', gap: 6 },
  actionBtn:      { flex: 1, padding: 9, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', alignItems: 'center' },
  actionBtnText:  { fontSize: 11, fontWeight: '700' },
  empty:          { alignItems: 'center', padding: 60 },
  emptyText:      { color: '#5a7a9a', fontSize: 14 },
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  modalBox:       { backgroundColor: '#0b1528', margin: 16, marginTop: 60, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalTitle:     { fontSize: 16, fontWeight: '900', color: '#ddeeff', textAlign: 'center', marginBottom: 16 },
  fieldLabel:     { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:          { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  rolesGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  roleCard:       { width: '47%', padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.02)', alignItems: 'center', gap: 6 },
  roleLabel:      { fontSize: 12, fontWeight: '700', color: '#8aaac8' },
  cancelBtn:      { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  cancelBtnText:  { fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  saveBtn:        { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#00d4ff', alignItems: 'center' },
  saveBtnText:    { fontSize: 14, fontWeight: '900', color: '#000' },
  toast:          { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:      { fontSize: 13, fontWeight: '700', color: '#fff' },
})
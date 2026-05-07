import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, TextInput, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession, clearSession } from '../../lib/session'

export default function SettingsScreen() {
  const [session,  setSession]  = useState<any>(null)
  const [loading,  setLoading]  = useState(true)
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState('')

  // Tenant info
  const [tenantName, setTenantName] = useState('')
  const [tenantPhone,setTenantPhone]= useState('')
  const [tenantCity, setTenantCity] = useState('')
  const [taxRate,    setTaxRate]    = useState('15')

  // Password change
  const [oldPass, setOldPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confPass,setConfPass]= useState('')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadTenant(s.tenant_id)
  }

  async function loadTenant(tenant_id: string) {
    const { data } = await supabase.from('tenants').select('*').eq('id', tenant_id).single()
    if (data) {
      setTenantName(data.name || '')
      setTenantPhone(data.phone || '')
      setTenantCity(data.city || '')
      setTaxRate(String(data.tax_rate || 15))
    }
    setLoading(false)
  }

  async function saveTenantInfo() {
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      name: tenantName, phone: tenantPhone, city: tenantCity, tax_rate: Number(taxRate),
    }).eq('id', session.tenant_id)
    setSaving(false)
    if (!error) showToastMsg('✅ تم حفظ البيانات')
    else showToastMsg(`❌ ${error.message}`)
  }

  async function changePassword() {
    if (!oldPass || !newPass || !confPass) { showToastMsg('⚠️ املأ جميع الحقول'); return }
    if (newPass !== confPass) { showToastMsg('⚠️ كلمة المرور الجديدة غير متطابقة'); return }
    if (newPass.length < 4)   { showToastMsg('⚠️ كلمة المرور يجب أن تكون 4 أحرف على الأقل'); return }

    // تحقق من كلمة المرور القديمة
    const { data: user } = await supabase.from('users')
      .select('password_hash').eq('id', session.user.id).single()

    if (!user || user.password_hash !== oldPass) {
      showToastMsg('❌ كلمة المرور القديمة غير صحيحة'); return
    }

    setSaving(true)
    const { error } = await supabase.from('users')
      .update({ password_hash: newPass }).eq('id', session.user.id)
    setSaving(false)

    if (!error) {
      showToastMsg('✅ تم تغيير كلمة المرور')
      setOldPass(''); setNewPass(''); setConfPass('')
    } else showToastMsg(`❌ ${error.message}`)
  }

  async function handleLogout() {
    await clearSession()
    router.replace('/(auth)/login')
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  if (loading) return (
    <View style={[S.screen, { justifyContent: 'center', alignItems: 'center' }]}>
      <ActivityIndicator color="#00d4ff" />
    </View>
  )

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>⚙️ الإعدادات</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14 }}>

        {/* User info */}
        <View style={S.card}>
          <View style={S.userBox}>
            <View style={S.avatar}>
              <Text style={{ fontSize: 24 }}>👤</Text>
            </View>
            <View>
              <Text style={S.userName}>{session?.user?.name}</Text>
              <Text style={S.userRole}>@{session?.user?.username}</Text>
              <View style={S.roleBadge}>
                <Text style={S.roleBadgeText}>
                  {session?.user?.role === 'owner'   ? '👑 مالك'  :
                   session?.user?.role === 'manager' ? '🔵 مشرف'  :
                   session?.user?.role === 'cashier' ? '🟢 كاشير' : '🔧 عامل'}
                </Text>
              </View>
            </View>
          </View>
          <View style={S.tenantBox}>
            <Text style={S.tenantName}>🏢 {session?.tenant_name}</Text>
            <Text style={S.tenantSlug}>@{session?.tenant_slug}</Text>
          </View>
        </View>

        {/* Tenant settings — only owner */}
        {session?.user?.role === 'owner' && (
          <View style={S.card}>
            <Text style={S.cardTitle}>🏢 بيانات المغسلة</Text>

            <Text style={S.fieldLabel}>اسم المغسلة</Text>
            <TextInput style={S.input} placeholder="WashCloud" placeholderTextColor="#5a7a9a"
              value={tenantName} onChangeText={setTenantName} />

            <Text style={S.fieldLabel}>رقم الجوال</Text>
            <TextInput style={S.input} placeholder="05XXXXXXXX" placeholderTextColor="#5a7a9a"
              value={tenantPhone} onChangeText={setTenantPhone} keyboardType="phone-pad" />

            <Text style={S.fieldLabel}>المدينة</Text>
            <TextInput style={S.input} placeholder="الرياض" placeholderTextColor="#5a7a9a"
              value={tenantCity} onChangeText={setTenantCity} />

            <Text style={S.fieldLabel}>نسبة الضريبة %</Text>
            <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="15" placeholderTextColor="#5a7a9a"
              value={taxRate} onChangeText={setTaxRate} keyboardType="numeric" />

            <TouchableOpacity style={S.saveBtn} onPress={saveTenantInfo} disabled={saving}>
              {saving ? <ActivityIndicator color="#000" /> : <Text style={S.saveBtnText}>💾 حفظ البيانات</Text>}
            </TouchableOpacity>
          </View>
        )}

        {/* Change password */}
        <View style={S.card}>
          <Text style={S.cardTitle}>🔐 تغيير كلمة المرور</Text>

          <Text style={S.fieldLabel}>كلمة المرور الحالية</Text>
          <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="••••••••" placeholderTextColor="#5a7a9a"
            value={oldPass} onChangeText={setOldPass} secureTextEntry />

          <Text style={S.fieldLabel}>كلمة المرور الجديدة</Text>
          <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="••••••••" placeholderTextColor="#5a7a9a"
            value={newPass} onChangeText={setNewPass} secureTextEntry />

          <Text style={S.fieldLabel}>تأكيد كلمة المرور</Text>
          <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="••••••••" placeholderTextColor="#5a7a9a"
            value={confPass} onChangeText={setConfPass} secureTextEntry />

          <TouchableOpacity style={[S.saveBtn, { backgroundColor: '#a78bfa' }]} onPress={changePassword} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={[S.saveBtnText, { color: '#fff' }]}>🔐 تغيير كلمة المرور</Text>}
          </TouchableOpacity>
        </View>

        {/* App info */}
        <View style={S.card}>
          <Text style={S.cardTitle}>ℹ️ معلومات التطبيق</Text>
          <View style={S.infoRow}>
            <Text style={S.infoLabel}>الإصدار</Text>
            <Text style={S.infoValue}>1.0.0</Text>
          </View>
          <View style={S.infoRow}>
            <Text style={S.infoLabel}>المنصة</Text>
            <Text style={S.infoValue}>React Native + Expo</Text>
          </View>
          <View style={S.infoRow}>
            <Text style={S.infoLabel}>قاعدة البيانات</Text>
            <Text style={S.infoValue}>Supabase</Text>
          </View>
        </View>

        {/* Logout */}
        <TouchableOpacity style={S.logoutBtn} onPress={handleLogout}>
          <Text style={S.logoutBtnText}>🚪 تسجيل الخروج</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  )
}

const S = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#060d1a' },
  header:        { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:       { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:   { color: '#8aaac8', fontSize: 18 },
  headerTitle:   { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  card:          { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1a2d4a' },
  cardTitle:     { fontSize: 13, fontWeight: '900', color: '#ddeeff', marginBottom: 14 },
  userBox:       { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  avatar:        { width: 56, height: 56, borderRadius: 16, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1.5, borderColor: 'rgba(0,212,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  userName:      { fontSize: 16, fontWeight: '900', color: '#ddeeff', marginBottom: 2 },
  userRole:      { fontSize: 12, color: '#5a7a9a', marginBottom: 6 },
  roleBadge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(0,212,255,0.1)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', alignSelf: 'flex-start' },
  roleBadgeText: { fontSize: 11, fontWeight: '700', color: '#00d4ff' },
  tenantBox:     { paddingTop: 12, borderTopWidth: 1, borderTopColor: '#1a2d4a' },
  tenantName:    { fontSize: 14, fontWeight: '700', color: '#ddeeff', marginBottom: 2 },
  tenantSlug:    { fontSize: 12, color: '#5a7a9a' },
  fieldLabel:    { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:         { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  saveBtn:       { padding: 14, borderRadius: 12, backgroundColor: '#00d4ff', alignItems: 'center', marginTop: 4 },
  saveBtnText:   { fontSize: 14, fontWeight: '900', color: '#000' },
  infoRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#1a2d4a' },
  infoLabel:     { fontSize: 13, color: '#5a7a9a' },
  infoValue:     { fontSize: 13, color: '#ddeeff', fontWeight: '700' },
  logoutBtn:     { padding: 16, borderRadius: 14, backgroundColor: 'rgba(255,85,102,0.1)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.3)', alignItems: 'center', marginBottom: 30 },
  logoutBtnText: { fontSize: 15, fontWeight: '900', color: '#ff5566' },
  toast:         { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:     { fontSize: 13, fontWeight: '700', color: '#fff' },
})
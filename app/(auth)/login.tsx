import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { saveSession } from '../../lib/session'

export default function LoginScreen() {
  const [slug,     setSlug]     = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading,  setLoading]  = useState(false)

  async function handleLogin() {
    if (!slug || !username || !password) {
      Alert.alert('تنبيه', 'يرجى ملء جميع الحقول')
      return
    }
    setLoading(true)

    const { data: tenant } = await supabase
      .from('tenants').select('id,name,slug')
      .eq('slug', slug.trim().toLowerCase()).single()

    if (!tenant) {
      Alert.alert('خطأ', 'المغسلة غير موجودة')
      setLoading(false); return
    }

    const { data: user } = await supabase
      .from('users').select('*')
      .eq('tenant_id', tenant.id)
      .eq('username', username.trim())
      .eq('active', true).single()

    if (!user || user.password_hash !== password) {
      Alert.alert('خطأ', 'بيانات الدخول غير صحيحة')
      setLoading(false); return
    }

    await saveSession({
      user,
      tenant_id:   tenant.id,
      tenant_name: tenant.name,
      tenant_slug: tenant.slug,
      branch_id:   user.branch_id,
    })

    router.replace('/(tabs)/dashboard')
    setLoading(false)
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🚗 WashCloud</Text>
      <TextInput
        style={styles.input}
        placeholder="اسم المغسلة (slug)"
        value={slug}
        onChangeText={setSlug}
        placeholderTextColor="#5a7a9a"
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        placeholder="اسم المستخدم"
        value={username}
        onChangeText={setUsername}
        placeholderTextColor="#5a7a9a"
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        placeholder="كلمة المرور"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholderTextColor="#5a7a9a"
      />
      <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'جاري...' : 'تسجيل الدخول'}</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: '#060d1a', justifyContent: 'center', padding: 24 },
  title:      { fontSize: 32, fontWeight: '900', color: '#00d4ff', textAlign: 'center', marginBottom: 40 },
  input:      { backgroundColor: '#0b1528', borderRadius: 14, padding: 16, color: '#ddeeff', fontSize: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1a2d4a', textAlign: 'right' },
  button:     { backgroundColor: '#00d4ff', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '900' },
})
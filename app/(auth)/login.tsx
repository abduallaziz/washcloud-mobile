import { useState } from 'react'
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native'
import { router } from 'expo-router'
import { saveSession } from '../../lib/session'

const API = 'https://sefay-api-production.up.railway.app'

export default function LoginScreen() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [loading,  setLoading]  = useState(false)

  async function handleLogin() {
    if (!email || !password) {
      Alert.alert('تنبيه', 'يرجى ملء جميع الحقول')
      return
    }
    setLoading(true)

    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      })
      const data = await res.json()

      if (!res.ok || !data.access_token) {
        Alert.alert('خطأ', data.message || 'بيانات الدخول غير صحيحة')
        setLoading(false); return
      }

      await saveSession({
        user:         data.user,
        tenant_id:    data.user.tenant_id,
        tenant_name:  data.tenant_name || '',
        tenant_slug:  data.tenant_slug || '',
        branch_id:    data.user.branch_id,
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      })

      router.replace('/(tabs)/dashboard')
    } catch (e) {
      Alert.alert('خطأ', 'تعذر الاتصال بالخادم')
    }
    setLoading(false)
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>☁️ Sefay</Text>
      <TextInput
        style={styles.input}
        placeholder="البريد الإلكتروني"
        value={email}
        onChangeText={setEmail}
        placeholderTextColor="#5a7a9a"
        autoCapitalize="none"
        keyboardType="email-address"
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
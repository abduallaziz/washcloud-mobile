import { useEffect } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { getSession } from '../lib/session'

export default function Index() {
  useEffect(() => {
    checkSession()
  }, [])

  async function checkSession() {
    try {
      const s = await getSession()
      if (s) {
        router.replace('/(tabs)/dashboard')
      } else {
        router.replace('/(auth)/login')
      }
    } catch {
      router.replace('/(auth)/login')
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#060d1a', alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color="#00d4ff" size="large" />
    </View>
  )
}
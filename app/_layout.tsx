import { useEffect, useState } from 'react'
import { Stack, router } from 'expo-router'
import { View, ActivityIndicator } from 'react-native'
import { getSession } from '../lib/session'

export default function RootLayout() {
  const [loading, setLoading] = useState(true)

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
    } catch (e) {
      router.replace('/(auth)/login')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="worker" />
    </Stack>
  )
}
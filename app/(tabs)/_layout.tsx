import { Tabs } from 'expo-router'

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: 'none' } }}>
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="pos" />
      <Tabs.Screen name="queue" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="customers" />
      <Tabs.Screen name="services" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="workers" />
      <Tabs.Screen name="expenses" />
      <Tabs.Screen name="branches" />
      <Tabs.Screen name="users" />
      <Tabs.Screen name="settings" />
      <Tabs.Screen name="owner" />
    </Tabs>
  )
}
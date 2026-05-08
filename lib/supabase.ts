import { createClient } from '@supabase/supabase-js'
import AsyncStorage from '@react-native-async-storage/async-storage'

const supabaseUrl = 'https://hlarjiahlbnxvabomkvu.supabase.co'
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhsYXJqaWFobGJueHZhYm9ta3Z1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0MTMxODAsImV4cCI6MjA5MDk4OTE4MH0.0PktaHPG4LPDJWeByyw6H_cAGBot2gPS3yOdMQQ_d0s'

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})
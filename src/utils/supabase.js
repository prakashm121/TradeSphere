import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://hexxnpoawtwikpwcbivt.supabase.co'
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_ml72dVoZnvdtqoSBy71J2g_gPnfJBmM'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

/**
 * Initiates Google OAuth Sign-In via Supabase.
 * Redirects the user to Google authentication and back to the current window origin.
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  })
  if (error) {
    throw error
  }
  return data
}

/**
 * Signs out from Supabase Auth session.
 */
export async function signOutSupabase() {
  try {
    await supabase.auth.signOut()
  } catch (err) {
    console.warn('Supabase sign-out warning:', err)
  }
}

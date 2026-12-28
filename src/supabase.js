import {createClient} from '@supabase/supabase-js'

function connect(){
  const url=import.meta.env.VITE_SUPABASE_URL
  const key=import.meta.env.VITE_SUPABASE_ANON_KEY
  if(!url||!key)return null
  try{
    return createClient(url,key,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
    })
  }catch{return null}
}

export const supabase=connect()

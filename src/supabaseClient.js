
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://eptlkgfspvsigyagbgif.supabase.co';
const supabaseAnonKey = 'sb_publishable_6kKk_OaNp3CQiIzhBVeTNQ_upvfV1sd';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
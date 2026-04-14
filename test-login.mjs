const SUPABASE_URL = "https://awogszyxtoopndejqzep.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF3b2dzenl4dG9vcG5kZWpxemVwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5MTM2MTksImV4cCI6MjA5MTQ4OTYxOX0.gqKB8uoVmknuCI88qcktnmbWJ0U6T5Ob_7WkJPGHNJo";

const email = "aayush09345@gmail.com";
const password = "Aayush@1422#";

const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
  },
  body: JSON.stringify({
    email,
    password,
  }),
});

const data = await res.json();
console.log(JSON.stringify(data, null, 2));
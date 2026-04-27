import os
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

try:
    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_KEY"]
    client = create_client(url, key)
    # Perform a simple query to check connection
    response = client.from_("profiles").select("*").limit(1).execute()
    print("✅ Supabase connection successful!")
    print(f"Data: {response.data}")
except Exception as e:
    print(f"❌ Connection failed: {e}")

# Website ko Vercel par kaise daalein

**Keys aur password sirf Vercel ke "Environment Variables" mein khud type karein.** Chat, WhatsApp, email ya GitHub mein kabhi na daalein. GitHub repo Public hai, isliye members ki CSV bhi usme na daalein.

## 1. Kya chahiye

| Kya | Kyun | Kharcha |
|---|---|---|
| Vercel account | Website yahan chalti hai | Hobby plan free hai, par **sirf niji, bina kamai wale kaam ke liye**. Premium bechna shuru karne se pehle Pro plan lein |
| TiDB Cloud account, **Starter** | Online database. Photo, voice note aur biodata bhi isi mein rehte hain | 5 GB tak free, card nahi chahiye |
| MSG91 + DLT | Mobile number ki jaanch, SMS se login, naya password. Iske bina register aur login password se chalte hain, par number asli hai ya nahi yeh pakka nahi hota | Paid |
| Razorpay, email box | Premium ka payment, email | Baad mein bhi jud sakte hain |

## 2. Database

1. https://tidbcloud.com par account banayein.
2. **Starter** instance banayein. Region **Singapore** (AWS) chunein, website bhi wahin chalti hai.
3. Instance kholein → **Connect** → **Generate Password**. Yahan host, port, user aur password dikhte hain. Password ek hi baar dikhta hai.

## 3. Environment Variables

Vercel → project → **Settings** → **Environment Variables**. Sab mein **Production** chunein.

| Naam | Kya likhna hai | Zaroori? |
|---|---|---|
| `TIDB_HOST` | Step 2 ka host, `...tidbcloud.com` | Haan |
| `TIDB_PORT` | `4000` | Haan |
| `TIDB_USER` | Step 2 ka user, `.root` tak poora | Haan |
| `TIDB_PASSWORD` | Step 2 ka password | Haan |
| `TIDB_DATABASE` | `test` (Starter mein pehle se bana hota hai) | Haan |
| `APP_SECRET` | Lamba random text. **Live hone ke baad kabhi na badlein** | Haan |
| `CRON_SECRET` | Doosra lamba random text | Haan |
| `ADMIN_SETUP_KEY` | Teesra lamba random text. Pehla admin banne ke baad hata dein | Sirf shuru mein |
| `MSG91_...`, `SMTP_...`, `RAZORPAY_...`, `VAPID_...` | Matlab [DEPLOY-HOSTINGER.md](DEPLOY-HOSTINGER.md) ke step 6 mein | Baad mein |
| `SITE_URL` | Sirf apna domain jodne par: `https://aapkisite.com` | Nahi |

Random text banane ke liye PowerShell mein yeh teen baar chalayein:

```powershell
node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
```

`UPLOAD_DIR`, `PROXY_HOPS` aur `LOCAL_TEST` Vercel par **na** daalein.

Variable badalne ke baad **Deployments** → upar wali line ka `...` → **Redeploy**. Tabhi naya variable lagta hai.

## 4. Pehla admin

1. `https://AAPKA-PATA.vercel.app/admin/setup` kholein.
2. `ADMIN_SETUP_KEY`, naam, email aur naya password (kam se kam 10 akshar) daalein. Tables isi waqt banti hain, isliye ek minute lag sakta hai.
3. Vercel mein `ADMIN_SETUP_KEY` hata kar Redeploy karein.
4. Admin → **Settings** mein "Services to connect later" kholein. Jo service abhi judi nahi hai, wahan likhi hogi. Koi asli kharabi ho to peela box upar dikhega.

## SMS se pehle member login

Jab tak MSG91 nahi juda, log mobile number aur password se khud register kar sakte hain. Admin → **Approvals** mein aisi profile par "Registered without an SMS code" likha aata hai, approve karne se pehle number par phone kar lein. Password bhool jaaye to naya password MSG91 judne ke baad hi banega. MSG91 ki keys lagte hi code apne aap zaroori ho jaata hai.

CSV se aaye member ke liye: Admin → **Import** se CSV save karein → **Approvals** mein approve karein → **Members** mein member kholein → **Login link**. Link se parivaar apna password khud rakhta hai. Link ek hi baar aur 14 din chalta hai, aur sirf us profile ke liye banta hai jisme kabhi kisi ne login nahi kiya. Link sirf usi parivaar ko bhejein. Uske baad member **Family** page se parents ya bhai-behen ko jodta hai: SMS band ho to use link milta hai jo woh khud WhatsApp kar sakta hai.

## 5. Update

GitHub ki `main` branch mein naya code jaate hi Vercel khud nayi site bana deta hai. Update mein `db/migrations` ki koi nayi file ho to live site apni tables khud badal leti hai: nayi site par pehla page khulte hi, usme kuch second lag sakte hain. Kabhi yeh na ho paaye to admin mein upar peela box aur button dikhega.

## Vercel par kya alag hai

- Ek file **4.5 MB** se badi upload nahi hoti. Photo upload se pehle khud chhoti ho jaati hai, par badi biodata PDF ruk jaayegi.
- Free plan par timed kaam (daily suggestions, reminder, email alert) din mein ek baar chalte hain. Hostinger par har ghante chalte the.
- Database 5 GB bhar jaaye ya mahine ki free limit khatam ho jaaye to site ruk jaati hai. TiDB Cloud mein usage dekhte rahein.
- Database ka backup TiDB Cloud mein dekhein ki aapke plan mein kitne din ka milta hai.

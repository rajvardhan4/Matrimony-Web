# Website ko Hostinger par kaise daalein

Yeh guide shuru se aakhir tak hai. Upar se neeche, ek-ek step karein.
Hostinger apne button ke naam kabhi-kabhi badalta hai. Naam thoda alag ho to milta-julta button dekhein.

**Dhyan rakhein:** password aur keys sirf Hostinger ke "Environment variables" mein khud type karein. Chat, WhatsApp ya email mein kabhi na bhejein.

---

## 1. Pehle yeh cheezein le lein

| Kya | Kyun | Zaroori kab |
|---|---|---|
| Hostinger ka plan jisme **Node.js web app** chalti ho (Web ya Cloud hosting) | Website yahin chalegi | Sabse pehle |
| Domain, jaise `aapkisite.com` | Website ka pata | Sabse pehle |
| MSG91 account + DLT registration | SMS se OTP aur nyota | Iske bina register password se chalta hai, par number ki jaanch aur naya password nahi. DLT mein kuch din lagte hain, isliye aaj hi shuru karein |
| Hostinger ka email box, jaise `help@aapkisite.com` | Email bhejne ke liye | Live hone se pehle |
| Razorpay account (KYC ke saath) | Premium ka payment | Premium bechne se pehle |

---

## 2. Database banayein

1. hPanel kholein → **Websites** → apni website → **Dashboard**.
2. Left mein **Databases** → **Management** (MySQL databases).
3. Database name, username aur password bharein. Password mein sirf **letters aur numbers** rakhein, kam se kam 20. `@ : / #` jaise nishan na rakhein, warna address toot jaata hai.
4. **Create** dabayein. Teeno cheezein (poora naam, jaise `u123456_maheshmilan`) kahin surakshit likh lein.

### Tables banayein
1. Usi page par database ke saamne **Enter phpMyAdmin** dabayein.
2. Left mein apna database chunein. Woh **khaali** hona chahiye.
3. Upar **Import** → **Choose file** → project ki file `db/mahesh-milan.sql` → neeche **Import**.
4. Left mein tables ki list dikhni chahiye. Ho gaya.

> SSH aata ho to `.sql` ki jagah yeh command bhi chalti hai: `npm run db:migrate`. Dono mein se ek hi karein.

---

## 3. Photos ke liye private folder banayein

Photos, voice notes aur biodata **website ke folder ke bahar** rehne chahiye. Warna naya version daalte hi sab mit jaayega.

1. hPanel → **Files** → **File Manager**.
2. `domains` → `aapkisite.com` folder kholein. Yahan `public_html` dikhega.
3. `public_html` ke **andar nahi, uske saath** ek naya folder banayein: `private-uploads`.
4. Uska poora pata likh lein. Aisa hoga:
   `/home/u123456/domains/aapkisite.com/private-uploads`

---

## 4. Secret keys banayein

Teen lambe random text chahiye. Apne computer par PowerShell mein yeh command **teen baar** chalayein. Har baar naya text aayega:

```powershell
node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
```

- pehla: `APP_SECRET`
- doosra: `CRON_KEY`
- teesra: `ADMIN_SETUP_KEY`

Browser notification ke liye ek baar yeh chalayein. Do keys milengi, Public aur Private. (Command `web` folder mein chalayein.)

```powershell
npx web-push generate-vapid-keys
```

---

## 5. Website daalein

### Tareeka A: ZIP se (sabse aasaan)

`web` folder mein yeh command ZIP bana deti hai. Isme keys, test photos aur `node_modules` nahi jaate.

```powershell
git archive --format=zip -o mahesh-milan-site.zip HEAD
```

1. hPanel → **Websites** → **Add Website** → Node.js / "Push your code, we host it" wala option.
2. Domain chunein → **Upload your files** → `mahesh-milan-site.zip`.

### Tareeka B: GitHub se (update karna aasaan)

1. GitHub par ek **Private** repository banayein aur sirf `web` folder ka code usme push karein.
2. Hostinger mein **Add Website** → GitHub → repository chunein → branch `main`.

### Settings (dono tareekon mein)

| Setting | Value |
|---|---|
| Framework | Next.js |
| Node version | 24 (ya 22) |
| Build command | `build` (yaani `npm run build`) |
| Output folder | `.next` |
| Root folder | khaali / `./` |

---

## 6. Environment variables bharein

Hostinger `.env.example` padhkar naamon ki list khud dikha sakta hai. Jo abhi nahi hai use list se **hata dein**, khaali na chhodein. Baad mein jod sakte hain.

| Naam | Kya likhna hai | Zaroori? |
|---|---|---|
| `SITE_URL` | `https://aapkisite.com` (aakhir mein `/` nahi) | Haan |
| `DATABASE_URL` | `mysql://USERNAME:PASSWORD@127.0.0.1:3306/DATABASENAME` | Haan |
| `UPLOAD_DIR` | Step 3 wala poora pata | Haan |
| `APP_SECRET` | Step 4 ka pehla text. **Live hone ke baad kabhi na badlein** | Haan |
| `CRON_KEY` | Step 4 ka doosra text | Haan |
| `ADMIN_SETUP_KEY` | Step 4 ka teesra text. Pehla admin banne ke baad hata dein | Sirf shuru mein |
| `MSG91_AUTH_KEY` | MSG91 ki auth key | Haan |
| `MSG91_OTP_TEMPLATE` | OTP template ki ID. Template mein variable ka naam `OTP` | Haan |
| `MSG91_INVITE_TEMPLATE` | Nyote ke template ki ID. Variables: `NAME`, `LINK` | Haan |
| `MSG91_ALERT_TEMPLATE` | "Naya jawab aaya" template. Variable: `LINK` | Nahi |
| `SMTP_HOST` | `smtp.hostinger.com` | Email ke liye |
| `SMTP_PORT` | `465` | Email ke liye |
| `SMTP_USER` | Poora email, jaise `help@aapkisite.com` | Email ke liye |
| `SMTP_PASSWORD` | Us email box ka password | Email ke liye |
| `MAIL_FROM` | Wahi email | Email ke liye |
| `RAZORPAY_KEY_ID` | Razorpay → Settings → API Keys | Payment ke liye |
| `RAZORPAY_KEY_SECRET` | Wahin se | Payment ke liye |
| `RAZORPAY_WEBHOOK_SECRET` | Aapka khud chuna lamba text (step 10) | Payment ke liye |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Step 4 ki do keys | Browser notification ke liye |
| `PROXY_HOPS` | Aam taur par hata dein. Sirf Hostinger CDN chalu ho to `2` | Nahi |

`LOCAL_TEST` naam ki koi cheez server par **na** daalein.

Ab **Deploy** dabayein. 2 se 5 minute lagte hain. Baad mein koi variable badlein to save karne par site khud dobara banti hai.

---

## 7. Domain aur SSL

1. Domain Hostinger ka hi hai to jud jaata hai. Kahin aur se liya hai to Hostinger jo **nameservers** dikhaye, woh domain wali company mein daalein. 24 ghante tak lag sakte hain.
2. hPanel → **Security** → **SSL** → domain ke saamne **Active** hona chahiye. Nahi to **Install SSL**.
3. Wahin **Force HTTPS** on karein.
4. `https://aapkisite.com` kholein. Login page dikhna chahiye.

---

## 8. Pehla admin banayein

1. `https://aapkisite.com/admin/setup` kholein.
2. `ADMIN_SETUP_KEY`, apna naam, email aur naya password (kam se kam 10 akshar) daalein.
3. Koi default password nahi hai. Yeh page **sirf ek baar** chalta hai, uske baad band ho jaata hai.
4. Ab Hostinger mein `ADMIN_SETUP_KEY` hata dein.
5. Admin login ka pata: `https://aapkisite.com/admin`
6. Admin → **Settings** mein "Services to connect later" kholein. Jo service abhi judi nahi hai, wahan likhi hogi. Koi asli kharabi ho to peela box upar dikhega. Yahin helpline number bhi daalein.
7. Purana data ho to Admin → **Import** kholein. **Download sample file** lein, bharein, CSV UTF-8 mein save karein aur wahin upload karein. Profiles **Approvals** mein aayengi.

---

## 9. Cron jobs (apne aap chalne wale kaam)

hPanel → **Advanced** → **Cron Jobs** → **Custom**. Do jobs banayein. `CRONKEY` ki jagah apni `CRON_KEY`:

**Har ghante** (minute `5`, baaki sab `*`):

```
curl -s "https://aapkisite.com/api/v1/cron/hourly?key=CRONKEY"
```

**Roz ek baar** (minute `30`, hour `20`, baaki `*`; Hostinger UTC time leta hai, India mein yeh raat 2 baje hai):

```
curl -s "https://aapkisite.com/api/v1/cron/daily?key=CRONKEY"
```

Galti se do baar chal jaayein to bhi nuksaan nahi hota.

---

## 10. Razorpay

1. Pehle Razorpay ko **Test mode** mein rakhkar test keys daalein aur ek payment karke dekhein.
2. Razorpay → **Settings** → **Webhooks** → **Add**:
   - URL: `https://aapkisite.com/api/v1/hooks/razorpay`
   - Secret: ek lamba text. Wahi `RAZORPAY_WEBHOOK_SECRET` mein bhi daalein.
   - Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`
3. Sab sahi ho to Live mode ki keys daalein, aur Live mode mein webhook dobara banayein.

---

## 11. Sabko batane se pehle khud check karein

- [ ] Apne number se register karein. OTP aana chahiye.
- [ ] Photo daalein, admin se approve karein.
- [ ] Doosre phone se ek aur profile banayein, rishta bhejein, haan karein, chat karein.
- [ ] Parivaar ko nyota bhejein. SMS ka link khulna chahiye.
- [ ] Settings mein email jodein. Code email mein aana chahiye.
- [ ] Test mode mein Premium lein, admin se refund karein.
- [ ] Hostinger mein ek baar dobara **Deploy** karke dekhein ki photos abhi bhi hain.

---

## 12. Backup

**Database aur photos dono ka backup chahiye.** Ek ke bina doosra adhoora hai.

Hafte mein ek baar:
1. **Database:** phpMyAdmin → database → **Export** → Quick → SQL → Export. File apne computer par rakhein.
2. **Photos:** File Manager → `private-uploads` par right click → **Compress** → ZIP download karein → server se woh ZIP mita dein.

Yeh files members ki niji jaankari hain. Password wale computer ya drive mein hi rakhein. hPanel → **Files** → **Backups** mein Hostinger ke apne backup bhi hote hain, plan ke hisaab se roz ya hafte mein.

**Wapas laana (restore):**
1. phpMyAdmin → ek naya khaali database → **Import** → apni `.sql` file.
2. File Manager → photos ki ZIP `private-uploads` mein **Extract** karein.
3. `DATABASE_URL` mein naye database ka naam daalein. `APP_SECRET` wahi purana rahe.

---

## 13. Baad mein naya version daalna

1. Pehle backup (step 12).
2. ZIP: website ke dashboard se nayi ZIP upload karein. GitHub: bas push karein, site khud banegi.
3. Admin → **Settings** kholein. "The database needs an update" likha ho to **Update the database now** dabayein.

Members, chat aur photos surakshit rehte hain, kyunki woh database aur `private-uploads` mein hain, website ke code mein nahi. **`mahesh-milan.sql` dobara import na karein.** Woh sirf pehli baar ke liye hai.

---

## Kuch gadbad ho to

| Kya dikhta hai | Kya dekhein |
|---|---|
| Deploy fail | Build log ki aakhri lines. Node version 22 ya 24 hai? |
| 503 ya "database" wali galti | `DATABASE_URL`: host `127.0.0.1` hai? Password mein `@` ya `#` to nahi? |
| "SMS is not set up yet" | `MSG91_AUTH_KEY` aur `MSG91_OTP_TEMPLATE` |
| Login ke baad fir login page | `SITE_URL` mein `https://` aur sahi domain hai? |
| Photo upload nahi hoti | Admin → Settings ka peela box, aur `UPLOAD_DIR` ka pata |
| Pehli baar site dheere khulti hai | Koi na aaye to Hostinger app ko sula deta hai. Pehla page thoda ruk kar khulta hai, phir tez |

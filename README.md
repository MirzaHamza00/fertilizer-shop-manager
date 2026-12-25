# Zarai Shop Manager

A free desktop app for an agri-inputs shop (pesticides, fertilizer, micronutrients, seed).
It runs on **Windows** and **Mac** laptops, works fully **offline**, and keeps each laptop's data in one file on that laptop.

## Download

Latest version, no GitHub account needed: **https://github.com/MirzaHamza00/fertilizer-shop-manager/releases/latest**

- Windows: https://github.com/MirzaHamza00/fertilizer-shop-manager/releases/latest/download/Zarai-Shop-Manager-Windows.zip
- Mac (Apple chip): https://github.com/MirzaHamza00/fertilizer-shop-manager/releases/latest/download/Zarai-Shop-Manager-Mac-Apple-Silicon.zip
- Mac (Intel, macOS 11 Big Sur or newer): https://github.com/MirzaHamza00/fertilizer-shop-manager/releases/latest/download/Zarai-Shop-Manager-Mac-Intel.zip
- Older Intel Mac (macOS 10.15 Catalina, e.g. MacBook 2015): https://github.com/MirzaHamza00/fertilizer-shop-manager/releases/latest/download/Zarai-Shop-Manager-Mac-Intel-Old-macOS.zip
- Browser version (no install, open index.html in Chrome): https://github.com/MirzaHamza00/fertilizer-shop-manager/raw/main/downloads/Zarai-Shop-Manager-Browser.zip

On first start choose **I have a backup file (.xlsx) to restore** and pick your data file.

## What it does

| Area | What you can do |
|---|---|
| **Dashboard** | Today's and this month's sales (with change vs before), net profit, udhaar to collect, a 30-day sales chart, sales vs expenses for 6 months, sales by category, how sales were paid, expiry and low-stock alerts, top udhaar clients |
| **Sales** | Bill with several items and a discount. Choose **Walk-in**, **Existing client** (search by name, village or phone) or **New client** (name and type required; warns if the name already exists). A clear status shows **Fully paid**, **Partly paid** or **Udhaar**, and each sale in the list carries that status. Printable receipt. Stock is taken from the batch that expires first, and expired stock can't be sold |
| **Purchases** | Stock in, with batch no., expiry date and cost. Part-paid purchases go to the supplier's account |
| **Stock & Products** | Product list, stock by batch, expiry warnings, write off expired or damaged stock |
| **Clients** | Every client with a type (Farmer, Dealer, Company, Other) and their account: bills, payments, udhaar balance, last payment |
| **Suppliers** | What you owe each supplier, and payments made |
| **Shop Expenses** | Rent, salaries, electricity, transport and so on |
| **Reports** | Profit & loss, 12-month chart, best-selling products, sales and expenses by category, for any dates |
| **Owner's Section** (PIN lock) | Every investment (business, property, partnership): money put in, returns, capital taken out. Personal and household expenses |
| **Data & Settings** | Move or combine data between laptops, backups, export to Excel, PIN |

## Working with records

Click any row in any table to open that record. From there you can edit it, delete or cancel it, and for clients and suppliers take a payment or open the full account. Sales and purchases can be edited after saving; if stock from a purchase has already been sold, its products and quantities stay locked. Fields marked with a red * are required.

## Moving data between laptops

1. On laptop A, go to **Data & Settings → Export data file**. Send the file by USB, email or WhatsApp.
2. On laptop B, go to **Data & Settings**, choose a mode, then **Choose data file…**:
   - **Add to this laptop**: keeps B's data and adds A's records. Each shop stays separate, and a **Showing** menu appears at the top so you can view one shop or **All shops combined**. Importing a newer file from A again updates it without making duplicates.
   - **Replace this laptop's data**: B becomes an exact copy of A. Use this when moving to a new laptop.
3. The **Owner's Section** is only included if you tick **Include Owner's Section** when exporting.

## Backups

- The app saves after every change.
- It keeps a daily copy for the last 30 days. It also makes an extra copy before every import or delete-all. Open them from **Data & Settings → Open backups folder**.
- Once a week, export a data file to a USB drive or Google Drive. If the laptop is lost, that file is the only copy.

---

# Making the Windows and Mac zip files (one-time setup on GitHub)

GitHub builds both zip files for free, so you don't need any developer tools on your own laptop.

## Step 1: Put this project on GitHub

**Option A: GitHub Desktop (easiest)**
1. Install GitHub Desktop from desktop.github.com and sign in.
2. **File → Add local repository**, then choose this folder. If it asks, click **create a repository** and then **Publish repository**. You can keep it **Private**.

**Option B: In the browser**
1. On github.com, click **New repository**, name it `zarai-shop-manager`, choose Private, and click **Create**.
2. Click **uploading an existing file** and drag in everything from this folder **except** the `.github` folder. Finder and Explorer often hide that folder anyway. Click **Commit changes**.
3. Click **Add file → Create new file**. Type the name `.github/workflows/build.yml`. Paste in the contents of `.github/workflows/build.yml` from this folder, then click **Commit changes**.

## Step 2: Build

1. In your repository, open the **Actions** tab. If asked, click **I understand… enable workflows**.
2. Click **Build app** on the left, then **Run workflow**, then the green **Run workflow** button.
3. Wait about 10 minutes until both jobs show a green tick.
4. Open the finished run. Under **Artifacts**, download:
   - `zips-windows-latest`, which contains `Zarai-Shop-Manager-1.0.0-win-x64.zip`
   - `zips-macos-latest`, which contains `…-mac-arm64.zip` (Apple chip: M1, M2, M3, M4) and `…-mac-x64.zip` (older Intel Macs)

GitHub wraps each artifact in an extra zip. Unzip it once to get the files above, and send those to your users.

**Tip:** if you make a release tag (for example `v1.0.1`), the zips are also attached to a **Release** page that you can share as a link. To release a new version, change `"version"` in `package.json` first.

If a build fails, open the red job, copy the last 30 lines of the log, and send them to Claude.

---

# Installing the app (send these steps with the zip)

## Windows
1. Unzip `Zarai-Shop-Manager-…-win-x64.zip`. Right-click it and choose **Extract All**.
2. Move the extracted folder somewhere safe, for example `Documents`.
3. Open the folder and double-click **Zarai Shop Manager.exe**.
4. The first time, Windows may say **"Windows protected your PC"**. This happens because the app isn't from a paid publisher. Click **More info → Run anyway**. You only need to do this once.
5. Optional: right-click the .exe and choose **Send to → Desktop (create shortcut)**.

## Mac
1. Double-click the zip to unzip it. Use **arm64** for Apple-chip Macs and **x64** for Intel Macs. To check, open  → About This Mac.
2. Drag **Zarai Shop Manager** into **Applications**.
3. Open it. macOS will say it can't verify the developer. Click **Done** (not "Move to Bin").
4. Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to Zarai Shop Manager. Then confirm. You only need to do this once.
5. If it ever says the app **"is damaged"**, open **Terminal** and run this line, then open the app again:
   ```
   xattr -cr "/Applications/Zarai Shop Manager.app"
   ```

## Updating to a new version
Install the new version over the old one. Your data is stored separately in the computer's app-data folder, so updating doesn't touch it. To be extra safe, export a data file first.

---

## For developers

```
npm install
npm start        # run the app
npm test         # data logic tests
```

The project has no frameworks and no build step:
- `renderer/core.js` holds all calculations and is tested in `test/core.test.js`
- `renderer/app.js` holds the screens, and `renderer/charts.js` the icons and charts
- `main.js` and `preload.js` handle file storage

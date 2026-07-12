# Boarding Pass Studio

A static, GitHub Pages-ready boarding pass system with two separate app pages:

- **Pass Creator** (`admin.html`): create routes, configure seats, issue boarding passes, generate QR codes and Code 128 barcodes, print passes, export/import data.
- **Scanner** (`scanner.html`): choose the active route, scan QR codes with a phone or laptop camera, manually enter barcode tokens, and show green/red validation states.

## Important storage note

GitHub Pages is static hosting, so it cannot safely maintain a shared live database by itself. This version stores routes and passes in the browser's `localStorage`.

- Creator and scanner work automatically when opened in the **same browser/profile**.
- To use a different scanner phone or computer, click **Export data** on the creator page, transfer the JSON file, and click **Import route data** on the scanner page.
- Camera access requires HTTPS, which GitHub Pages provides.

For automatic live synchronization across multiple devices, connect the app to a hosted backend such as Supabase or Firebase. Never place a private service key in a public GitHub repository.

## Deploy to GitHub Pages

1. Create a new GitHub repository.
2. Upload all files from this folder to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose the `main` branch and `/ (root)`, then click **Save**.
6. Open the GitHub Pages URL after deployment finishes.

## Local test

Because the JavaScript uses ES modules, run a small local web server instead of double-clicking the HTML files:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

## External libraries

The project loads these client-side libraries from public CDNs:

- `qrcodejs` for QR generation
- `JsBarcode` for Code 128 barcode generation
- `html5-qrcode` for camera scanning

No build tools or package installation are required.

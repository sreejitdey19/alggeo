# Elliptic Curves and Modular Forms — Interactive Website

An interactive mathematical companion exploring elliptic curves, lattices, modular forms,
the action of SL₂(ℤ), the j-invariant, and point counts over finite fields.

## Run locally

Open `index.html` in a modern browser. An internet connection is needed to load KaTeX
from its CDN for mathematical typesetting.

## Publish with GitHub Pages

1. Create a new GitHub repository (for example, `elliptic-curves-modular-forms`).
2. Upload `index.html`, `style.css`, and `script.js` to the repository's root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the `main` branch and `/ (root)` folder, then click **Save**.
6. Wait for GitHub Pages to publish the site. The URL will appear in the Pages section.

Keep all three files in the same folder (the repository root), because `index.html`
references `style.css` and `script.js` using relative paths.

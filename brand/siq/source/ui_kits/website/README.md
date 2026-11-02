# SIQ Experience website — UI kit
Recreation of the marketing site in `siq-experience (2)/src` (React + Tailwind v4 + motion). Routes: Home, Services (`/experience`), Partners, About, Games, Contact.
- `index.html` — click-through shell (Navbar + page + Footer). Last page persists in localStorage.
- `Home.jsx`, `Services.jsx`, `Partners.jsx`, `About.jsx`, `Contact.jsx`, `Games.jsx` — one file per route, composed from `window.SIQDesignSystem_322a09` components.
- `games-data.js` — first 12 entries of `src/data/games.json` (images hot-linked from vrdb.app).
Simplifications: whileInView stagger animations replaced by a single page fade-up; the contact form fakes the EmailJS send; lightbox omitted (unused in source); mobile menu not reproduced.
The Home CTA band hot-links the same Unsplash Monastery photo as the source.

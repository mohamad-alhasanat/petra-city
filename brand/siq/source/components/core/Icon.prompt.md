Renders a Lucide icon (the site's only icon set) as inline SVG; requires the Lucide UMD script on the page.
```jsx
<Icon name="ArrowRight" size={20} />
<Icon name="Star" size={12} fill="currentColor" color="var(--siq-sand)" />
```
Load: `<script src="https://unpkg.com/lucide@0.546.0/dist/umd/lucide.min.js"></script>`. Default size 24, stroke 2. Accent icons use `var(--siq-red)`; list icons in services use `var(--siq-sand)`.

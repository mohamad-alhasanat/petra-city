Fixed overlay dialog: black/80 blurred backdrop, #0f0f11 panel with white/10 border, 16px radius, close button top-right.
```jsx
<Modal open={!!game} onClose={()=>setGame(null)}>…</Modal>
```
Enters with fade + scale .95→1 + y 20→0.

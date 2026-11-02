/* @ds-bundle: {"format":4,"namespace":"SIQDesignSystem_322a09","components":[{"name":"Button","sourcePath":"components/core/Button.jsx"},{"name":"Icon","sourcePath":"components/core/Icon.jsx"},{"name":"IconButton","sourcePath":"components/core/IconButton.jsx"},{"name":"Alert","sourcePath":"components/feedback/Alert.jsx"},{"name":"Badge","sourcePath":"components/feedback/Badge.jsx"},{"name":"Modal","sourcePath":"components/feedback/Modal.jsx"},{"name":"FilterChip","sourcePath":"components/forms/FilterChip.jsx"},{"name":"FormField","sourcePath":"components/forms/FormField.jsx"},{"name":"SearchInput","sourcePath":"components/forms/SearchInput.jsx"},{"name":"Footer","sourcePath":"components/navigation/Footer.jsx"},{"name":"Navbar","sourcePath":"components/navigation/Navbar.jsx"},{"name":"ChapterCard","sourcePath":"components/surfaces/ChapterCard.jsx"},{"name":"CheckList","sourcePath":"components/surfaces/CheckList.jsx"},{"name":"ContactInfoCard","sourcePath":"components/surfaces/ContactInfoCard.jsx"},{"name":"FeatureCard","sourcePath":"components/surfaces/FeatureCard.jsx"},{"name":"GameCard","sourcePath":"components/surfaces/GameCard.jsx"},{"name":"GlassCard","sourcePath":"components/surfaces/GlassCard.jsx"},{"name":"StatBlock","sourcePath":"components/surfaces/StatBlock.jsx"}],"sourceHashes":{"components/core/Button.jsx":"43348be56a3c","components/core/Icon.jsx":"057a49bfffe6","components/core/IconButton.jsx":"0b2fbad2ac53","components/feedback/Alert.jsx":"90fffa58ee3c","components/feedback/Badge.jsx":"ecab24e26c7a","components/feedback/Modal.jsx":"8a4d51c1eae0","components/forms/FilterChip.jsx":"e9b172901331","components/forms/FormField.jsx":"9e7b8d763d9a","components/forms/SearchInput.jsx":"477d678fdd9b","components/navigation/Footer.jsx":"03333df03f6a","components/navigation/Navbar.jsx":"b66e1ce8fcbc","components/surfaces/ChapterCard.jsx":"741d54451b78","components/surfaces/CheckList.jsx":"931a113eb7f2","components/surfaces/ContactInfoCard.jsx":"bad8ac10c1c5","components/surfaces/FeatureCard.jsx":"73bef399cef2","components/surfaces/GameCard.jsx":"88299bea3e35","components/surfaces/GlassCard.jsx":"3ff2255ba2d4","components/surfaces/StatBlock.jsx":"b8cd29c998bd","ui_kits/website/About.jsx":"72ed74191b88","ui_kits/website/Contact.jsx":"4b9c81b54969","ui_kits/website/Games.jsx":"8a259e821397","ui_kits/website/Home.jsx":"a92e04f32c03","ui_kits/website/Partners.jsx":"c04284c9d1be","ui_kits/website/Services.jsx":"a3cf5490e390","ui_kits/website/games-data.js":"6e053648b036"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.SIQDesignSystem_322a09 = window.SIQDesignSystem_322a09 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/core/Icon.jsx
try { (() => {
const toPascal = n => n.includes('-') ? n.split('-').map(s => s[0].toUpperCase() + s.slice(1)).join('') : n[0].toUpperCase() + n.slice(1);
function Icon({
  name,
  size = 24,
  color = 'currentColor',
  strokeWidth = 2,
  fill = 'none',
  style,
  className
}) {
  const lib = typeof window !== 'undefined' && window.lucide && window.lucide.icons;
  let node = lib ? lib[toPascal(name)] || lib[name] : null;
  if (node && node[0] === 'svg') node = node[2];
  return React.createElement('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill,
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: {
      flexShrink: 0,
      display: 'block',
      ...style
    },
    className,
    'aria-hidden': true
  }, (node || []).map(([tag, attrs], i) => React.createElement(tag, {
    key: i,
    ...attrs
  })));
}
Object.assign(__ds_scope, { Icon });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Icon.jsx", error: String((e && e.message) || e) }); }

// components/core/Button.jsx
try { (() => {
const V = {
  primary: {
    bg: 'var(--siq-red)',
    bgH: 'rgba(147,34,7,.9)',
    fg: '#fff',
    sh: 'none',
    shH: 'none'
  },
  secondary: {
    bg: 'var(--siq-sand)',
    bgH: 'rgba(250,197,110,.9)',
    fg: '#000',
    sh: 'none',
    shH: 'none'
  },
  glow: {
    bg: 'var(--siq-sand)',
    bgH: '#fff',
    fg: '#000',
    sh: 'var(--glow-sand)',
    shH: 'var(--glow-sand-hover)'
  },
  link: {
    bg: 'transparent',
    bgH: 'transparent',
    fg: 'var(--siq-sand)',
    fgH: '#fff',
    sh: 'none',
    shH: 'none'
  }
};
const S = {
  sm: {
    p: '8px 24px',
    fs: 14,
    lh: '20px'
  },
  md: {
    p: '12px 24px',
    fs: 16,
    lh: '24px'
  },
  lg: {
    p: '16px 32px',
    fs: 18,
    lh: '28px'
  }
};
function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconLeft,
  fullWidth = false,
  disabled = false,
  children,
  onClick,
  type = 'button',
  href,
  style
}) {
  const [h, setH] = React.useState(false);
  const v = V[variant] || V.primary,
    s = S[size] || S.md,
    hov = h && !disabled;
  const scale = variant === 'primary' || variant === 'secondary';
  const st = {
    display: fullWidth ? 'flex' : 'inline-flex',
    width: fullWidth ? '100%' : undefined,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: variant === 'link' ? 0 : s.p,
    borderRadius: 9999,
    border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? .7 : 1,
    background: hov ? v.bgH : v.bg,
    color: hov && v.fgH ? v.fgH : v.fg,
    boxShadow: hov ? v.shH : v.sh,
    font: (variant === 'glow' ? 700 : 500) + ' ' + s.fs + 'px/' + s.lh + ' var(--font-sans)',
    textDecoration: 'none',
    transform: hov && scale ? 'scale(1.05)' : 'scale(1)',
    transition: 'all 300ms cubic-bezier(.4,0,.2,1)',
    ...style
  };
  const Tag = href ? 'a' : 'button';
  const isz = size === 'sm' ? 16 : 20;
  return /*#__PURE__*/React.createElement(Tag, {
    href: href,
    type: href ? undefined : type,
    disabled: disabled,
    onClick: onClick,
    style: st,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false)
  }, iconLeft && /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: iconLeft,
    size: isz
  }), children, icon && /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: isz
  }));
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Button.jsx", error: String((e && e.message) || e) }); }

// components/core/IconButton.jsx
try { (() => {
function IconButton({
  icon,
  variant = 'social',
  size,
  onClick,
  href,
  label,
  style
}) {
  const [h, setH] = React.useState(false);
  const d = variant === 'social' ? {
    sz: size || 40,
    is: 20,
    bg: h ? 'var(--siq-red)' : 'rgba(255,255,255,.05)',
    fg: h ? '#fff' : 'var(--siq-gray-400)',
    sh: 'var(--shadow-lg)'
  } : variant === 'close' ? {
    sz: size || 32,
    is: 20,
    bg: h ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.05)',
    fg: 'var(--siq-gray-400)',
    sh: 'none'
  } : {
    sz: size || 48,
    is: 24,
    bg: h ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.1)',
    fg: '#fff',
    sh: 'none'
  };
  const Tag = href ? 'a' : 'button';
  return /*#__PURE__*/React.createElement(Tag, {
    href: href,
    "aria-label": label,
    onClick: onClick,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      width: d.sz,
      height: d.sz,
      borderRadius: 9999,
      border: 'none',
      background: d.bg,
      color: d.fg,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      boxShadow: d.sh,
      transition: 'all 300ms cubic-bezier(.4,0,.2,1)',
      padding: 0,
      ...style
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: d.is
  }));
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Alert.jsx
try { (() => {
function Alert({
  tone = 'success',
  children
}) {
  const k = tone === 'error' ? 'error' : 'success';
  return /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 16,
      background: 'var(--siq-' + k + '-bg)',
      border: '1px solid var(--siq-' + k + '-border)',
      borderRadius: 8,
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      color: 'var(--siq-' + k + ')',
      font: '400 16px/24px var(--font-sans)'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: k === 'error' ? 'AlertCircle' : 'CheckCircle2',
    size: 20
  }), /*#__PURE__*/React.createElement("p", {
    style: {
      margin: 0
    }
  }, children));
}
Object.assign(__ds_scope, { Alert });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Alert.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Badge.jsx
try { (() => {
function Badge({
  children,
  tone = 'red'
}) {
  const t = {
    red: {
      bg: 'var(--siq-red)',
      fg: '#fff'
    },
    sand: {
      bg: 'var(--siq-sand)',
      fg: '#000'
    },
    glass: {
      bg: 'rgba(255,255,255,.05)',
      fg: 'var(--siq-gray-300)'
    }
  }[tone] || {};
  return /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '4px 12px',
      borderRadius: 9999,
      font: '700 12px/16px var(--font-sans)',
      textTransform: 'uppercase',
      letterSpacing: '.05em',
      background: t.bg,
      color: t.fg,
      boxShadow: tone === 'red' ? 'var(--shadow-lg)' : 'none'
    }
  }, children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Badge.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Modal.jsx
try { (() => {
function Modal({
  open = true,
  onClose,
  maxWidth = 1024,
  children
}) {
  if (!open) return null;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'fixed',
      inset: 0,
      zIndex: 50,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: onClose,
    style: {
      position: 'absolute',
      inset: 0,
      background: 'rgba(0,0,0,.8)',
      backdropFilter: 'blur(4px)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      width: '100%',
      maxWidth,
      maxHeight: '90vh',
      overflow: 'auto',
      background: 'var(--siq-modal)',
      border: '1px solid rgba(255,255,255,.1)',
      borderRadius: 16,
      boxShadow: 'var(--shadow-2xl)'
    }
  }, onClose && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      top: 16,
      right: 16,
      zIndex: 2
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "X",
    variant: "close",
    onClick: onClose,
    label: "Close"
  })), children));
}
Object.assign(__ds_scope, { Modal });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Modal.jsx", error: String((e && e.message) || e) }); }

// components/forms/FilterChip.jsx
try { (() => {
function FilterChip({
  label,
  selected = false,
  onClick
}) {
  const [h, setH] = React.useState(false);
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      padding: '10px 24px',
      borderRadius: 9999,
      font: '500 14px/20px var(--font-sans)',
      cursor: 'pointer',
      transition: 'all 300ms cubic-bezier(.4,0,.2,1)',
      background: selected ? 'var(--siq-sand)' : h ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.05)',
      color: selected ? '#000' : h ? '#fff' : 'var(--siq-gray-400)',
      border: selected ? '1px solid transparent' : '1px solid rgba(255,255,255,.05)',
      boxShadow: selected ? 'var(--glow-sand-sm)' : 'none'
    }
  }, label);
}
Object.assign(__ds_scope, { FilterChip });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/FilterChip.jsx", error: String((e && e.message) || e) }); }

// components/forms/FormField.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function FormField({
  label,
  as = 'input',
  type = 'text',
  name,
  placeholder,
  options = [],
  rows = 5,
  value,
  onChange,
  required
}) {
  const [f, setF] = React.useState(false);
  const st = {
    width: '100%',
    boxSizing: 'border-box',
    background: 'var(--siq-dark)',
    border: '1px solid ' + (f ? 'var(--siq-red)' : 'rgba(255,255,255,.1)'),
    borderRadius: 8,
    padding: '12px 16px',
    color: '#fff',
    font: '400 16px/24px var(--font-sans)',
    outline: 'none',
    transition: 'border-color 150ms cubic-bezier(.4,0,.2,1)',
    resize: 'vertical'
  };
  const p = {
    name,
    value,
    onChange,
    required,
    placeholder,
    style: st,
    onFocus: () => setF(true),
    onBlur: () => setF(false)
  };
  return /*#__PURE__*/React.createElement("div", null, label && /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'block',
      font: '500 14px/20px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      marginBottom: 8
    }
  }, label), as === 'select' ? /*#__PURE__*/React.createElement("select", p, options.map(o => /*#__PURE__*/React.createElement("option", {
    key: o,
    value: o
  }, o))) : as === 'textarea' ? /*#__PURE__*/React.createElement("textarea", _extends({
    rows: rows
  }, p)) : /*#__PURE__*/React.createElement("input", _extends({
    type: type
  }, p)));
}
Object.assign(__ds_scope, { FormField });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/FormField.jsx", error: String((e && e.message) || e) }); }

// components/forms/SearchInput.jsx
try { (() => {
function SearchInput({
  value,
  onChange,
  placeholder = 'Search by game or developer...'
}) {
  const [f, setF] = React.useState(false);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      width: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 12,
      top: '50%',
      transform: 'translateY(-50%)',
      color: 'var(--siq-gray-400)'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "Search",
    size: 20
  })), /*#__PURE__*/React.createElement("input", {
    value: value,
    onChange: onChange,
    placeholder: placeholder,
    onFocus: () => setF(true),
    onBlur: () => setF(false),
    style: {
      width: '100%',
      boxSizing: 'border-box',
      background: '#000',
      border: '1px solid ' + (f ? 'rgba(250,197,110,.5)' : 'rgba(255,255,255,.1)'),
      borderRadius: 8,
      padding: '16px 16px 16px 48px',
      color: '#fff',
      font: '400 16px/24px var(--font-sans)',
      outline: 'none',
      boxShadow: 'var(--shadow-lg)',
      transition: 'border-color 150ms'
    }
  }));
}
Object.assign(__ds_scope, { SearchInput });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/SearchInput.jsx", error: String((e && e.message) || e) }); }

// components/navigation/Footer.jsx
try { (() => {
const QL = ['Home', 'Services', 'For Partners', 'Games', 'About Us'];
function Footer({
  logoSrc = 'assets/logo-siq-experience.png',
  blurb = 'Pioneering the future of historical tourism. We blend cutting-edge virtual reality with meticulous archaeological research to resurrect the ancient Nabataean civilization of Petra.',
  links = QL,
  onNavigate,
  location = 'Petra, Jordan',
  phone = '+962779988644',
  email = 'info@siqexperiance.com',
  company = 'Siq Experience'
}) {
  const [h, setH] = React.useState(null);
  const hd = {
    font: '700 16px/24px var(--font-serif)',
    color: 'var(--siq-sand)',
    margin: '0 0 24px'
  };
  const li = {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    color: 'var(--siq-gray-400)',
    font: '400 16px/24px var(--font-sans)'
  };
  return /*#__PURE__*/React.createElement("footer", {
    style: {
      background: 'var(--siq-dark)',
      borderTop: '1px solid rgba(255,255,255,.1)',
      padding: '64px 0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '2fr 1fr 1fr',
      gap: 48,
      marginBottom: 48
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      paddingRight: 48
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: logoSrc,
    alt: company,
    style: {
      width: 150,
      height: 150,
      objectFit: 'contain',
      margin: '0 0 -50px -20px',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-400)',
      maxWidth: 448,
      font: '400 14px/1.625 var(--font-sans)',
      margin: '24px 0 0'
    }
  }, blurb), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      marginTop: 32
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "Facebook",
    label: "Facebook"
  }), /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "Instagram",
    label: "Instagram"
  }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    style: hd
  }, "Quick Links"), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: 'none',
      padding: 0,
      margin: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 16
    }
  }, links.map(l => /*#__PURE__*/React.createElement("li", {
    key: l
  }, /*#__PURE__*/React.createElement("a", {
    onClick: () => onNavigate && onNavigate(l),
    onMouseEnter: () => setH(l),
    onMouseLeave: () => setH(null),
    style: {
      color: h === l ? '#fff' : 'var(--siq-gray-400)',
      cursor: 'pointer',
      transition: 'color 150ms'
    }
  }, l))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    style: hd
  }, "Contact"), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: 'none',
      padding: 0,
      margin: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("li", {
    style: li
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "MapPin",
    size: 20,
    color: "var(--siq-red)"
  }), location), /*#__PURE__*/React.createElement("li", {
    style: li
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "Phone",
    size: 20,
    color: "var(--siq-red)"
  }), phone), /*#__PURE__*/React.createElement("li", {
    style: li
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "Mail",
    size: 20,
    color: "var(--siq-red)"
  }), email)))), /*#__PURE__*/React.createElement("div", {
    style: {
      borderTop: '1px solid rgba(255,255,255,.05)',
      paddingTop: 32,
      textAlign: 'center',
      color: 'var(--siq-gray-500)',
      font: '400 14px/20px var(--font-sans)'
    }
  }, "\xA9 ", new Date().getFullYear(), " ", company, ". All rights reserved.")));
}
Object.assign(__ds_scope, { Footer });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/Footer.jsx", error: String((e && e.message) || e) }); }

// components/navigation/Navbar.jsx
try { (() => {
const DEF = ['Home', 'Services', 'Partners', 'About', 'Games', 'Contact'];
function Navbar({
  links = DEF,
  active = 'Home',
  onNavigate,
  logoSrc = 'assets/logo-siq-experience.png',
  ctaLabel = 'Book Now',
  onCta,
  position = 'fixed'
}) {
  const [h, setH] = React.useState(null);
  return /*#__PURE__*/React.createElement("nav", {
    style: {
      position,
      top: 0,
      left: 0,
      width: '100%',
      zIndex: 50,
      background: 'rgba(0,0,0,.8)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      borderBottom: '1px solid rgba(255,255,255,.1)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px',
      height: 112,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }
  }, /*#__PURE__*/React.createElement("a", {
    onClick: () => onNavigate && onNavigate('Home'),
    style: {
      cursor: 'pointer',
      display: 'flex'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: logoSrc,
    alt: "SIQ",
    style: {
      width: 150,
      height: 150,
      objectFit: 'contain'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 32
    }
  }, links.map(l => /*#__PURE__*/React.createElement("a", {
    key: l,
    onClick: () => onNavigate && onNavigate(l),
    onMouseEnter: () => setH(l),
    onMouseLeave: () => setH(null),
    style: {
      padding: '8px 12px',
      borderRadius: 6,
      font: '500 14px/20px var(--font-sans)',
      cursor: 'pointer',
      color: active === l || h === l ? 'var(--siq-sand)' : 'var(--siq-gray-300)',
      transition: 'color 150ms'
    }
  }, l)), /*#__PURE__*/React.createElement(__ds_scope.Button, {
    size: "sm",
    onClick: onCta
  }, ctaLabel))));
}
Object.assign(__ds_scope, { Navbar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/Navbar.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/ChapterCard.jsx
try { (() => {
function ChapterCard({
  image,
  title,
  description,
  capacity,
  comingSoon = false,
  onClick
}) {
  const [h, setH] = React.useState(false);
  return /*#__PURE__*/React.createElement("div", {
    onClick: onClick,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      position: 'relative',
      overflow: 'hidden',
      borderRadius: 16,
      background: 'var(--siq-black)',
      border: '1px solid rgba(255,255,255,.05)',
      cursor: onClick ? 'pointer' : 'default'
    }
  }, comingSoon && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      top: 16,
      right: 16,
      zIndex: 10
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Badge, null, "Coming Soon")), /*#__PURE__*/React.createElement("div", {
    style: {
      height: 192,
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: image,
    alt: title,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block',
      transform: h ? 'scale(1.1)' : 'scale(1)',
      transition: 'transform 500ms cubic-bezier(.4,0,.2,1)'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 24
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '700 20px/28px var(--font-serif)',
      color: 'var(--siq-sand)',
      margin: '0 0 8px'
    }
  }, title), capacity && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
      color: 'rgba(147,34,7,.9)'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "Users",
    size: 16
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      font: '700 12px/16px var(--font-sans)',
      textTransform: 'uppercase',
      letterSpacing: '.05em'
    }
  }, capacity)), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, description)));
}
Object.assign(__ds_scope, { ChapterCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/ChapterCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/CheckList.jsx
try { (() => {
function CheckList({
  items = [],
  icon = 'CheckCircle2'
}) {
  return /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: 'none',
      padding: 0,
      margin: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 16
    }
  }, items.map((t, i) => /*#__PURE__*/React.createElement("li", {
    key: i,
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      color: 'var(--siq-gray-400)',
      font: '400 16px/24px var(--font-sans)'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: 20,
    color: "var(--siq-red)"
  }), t)));
}
Object.assign(__ds_scope, { CheckList });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/CheckList.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/GameCard.jsx
try { (() => {
function GameCard({
  title,
  developer,
  image,
  rating,
  tags = [],
  platforms = [],
  onClick
}) {
  const [h, setH] = React.useState(false);
  const tag = {
    font: '400 10px/15px var(--font-sans)',
    textTransform: 'uppercase',
    letterSpacing: '.05em',
    background: 'rgba(255,255,255,.05)',
    color: 'var(--siq-gray-300)',
    padding: '4px 8px',
    borderRadius: 2
  };
  return /*#__PURE__*/React.createElement("div", {
    onClick: onClick,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      background: 'var(--siq-dark)',
      borderRadius: 12,
      overflow: 'hidden',
      border: '1px solid ' + (h ? 'rgba(250,197,110,.5)' : 'rgba(255,255,255,.05)'),
      transition: 'all 300ms cubic-bezier(.4,0,.2,1)',
      cursor: 'pointer',
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      height: 192,
      overflow: 'hidden',
      background: '#000',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, image && /*#__PURE__*/React.createElement("img", {
    src: image,
    alt: title,
    style: {
      maxWidth: '100%',
      maxHeight: '100%',
      objectFit: 'contain',
      transform: h ? 'scale(1.05)' : 'scale(1)',
      transition: 'transform 500ms cubic-bezier(.4,0,.2,1)'
    }
  }), rating && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      top: 8,
      right: 8,
      background: 'rgba(0,0,0,.8)',
      backdropFilter: 'blur(4px)',
      padding: '4px 8px',
      borderRadius: 4,
      font: '600 12px/16px var(--font-sans)',
      color: 'var(--siq-sand)',
      display: 'flex',
      alignItems: 'center',
      gap: 4
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "Star",
    size: 12,
    fill: "currentColor"
  }), String(rating).split(' ')[0])), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 20,
      display: 'flex',
      flexDirection: 'column',
      flexGrow: 1
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '400 20px/28px var(--font-serif)',
      color: '#fff',
      margin: '0 0 4px',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    }
  }, title), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/20px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: '0 0 16px'
    }
  }, developer), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16
    }
  }, tags.slice(0, 3).map(t => /*#__PURE__*/React.createElement("span", {
    key: t,
    style: tag
  }, t)), tags.length > 3 && /*#__PURE__*/React.createElement("span", {
    style: {
      ...tag,
      color: 'var(--siq-gray-400)'
    }
  }, "+", tags.length - 3)), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 'auto',
      paddingTop: 16,
      borderTop: '1px solid rgba(255,255,255,.05)',
      font: '400 12px/16px var(--font-sans)',
      color: 'rgba(250,197,110,.7)'
    }
  }, platforms.slice(0, 2).join(', '), platforms.length > 2 ? ' ...' : '')));
}
Object.assign(__ds_scope, { GameCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/GameCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/GlassCard.jsx
try { (() => {
function GlassCard({
  padding = 32,
  hover = false,
  radius = 16,
  align,
  children,
  style
}) {
  const [h, setH] = React.useState(false);
  return /*#__PURE__*/React.createElement("div", {
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      background: hover && h ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.05)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,.1)',
      borderRadius: radius,
      padding,
      textAlign: align,
      transition: 'background-color 150ms cubic-bezier(.4,0,.2,1)',
      boxSizing: 'border-box',
      ...style
    }
  }, children);
}
Object.assign(__ds_scope, { GlassCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/GlassCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/ContactInfoCard.jsx
try { (() => {
function ContactInfoCard({
  icon,
  title,
  value
}) {
  return /*#__PURE__*/React.createElement(__ds_scope.GlassCard, {
    padding: 32
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 12,
      background: 'rgba(147,34,7,.2)',
      borderRadius: 8,
      display: 'flex'
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: 24,
    color: "var(--siq-red)"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '700 16px/24px var(--font-sans)',
      color: 'var(--siq-sand)',
      margin: 0
    }
  }, title), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 16px/24px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, value))));
}
Object.assign(__ds_scope, { ContactInfoCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/ContactInfoCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/FeatureCard.jsx
try { (() => {
function FeatureCard({
  icon,
  title,
  description,
  iconSize = 32,
  titleSize = 20,
  padding = 32,
  align = 'center',
  hover = true,
  children
}) {
  return /*#__PURE__*/React.createElement(__ds_scope.GlassCard, {
    padding: padding,
    hover: hover,
    align: align
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: align === 'center' ? 'center' : 'flex-start',
      marginBottom: 24
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: iconSize,
    color: "var(--siq-red)"
  })), /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '700 ' + titleSize + 'px/1.4 var(--font-serif)',
      color: 'var(--siq-sand)',
      margin: '0 0 16px'
    }
  }, title), description && /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 16px/24px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, description), children);
}
Object.assign(__ds_scope, { FeatureCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/FeatureCard.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/StatBlock.jsx
try { (() => {
function StatBlock({
  value,
  label
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      font: '700 36px/40px var(--font-sans)',
      color: 'var(--siq-red)',
      marginBottom: 8
    }
  }, value), /*#__PURE__*/React.createElement("div", {
    style: {
      font: '400 12px/16px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      textTransform: 'uppercase',
      letterSpacing: '.1em'
    }
  }, label));
}
Object.assign(__ds_scope, { StatBlock });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/StatBlock.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/About.jsx
try { (() => {
function AboutPage() {
  const {
    FeatureCard
  } = window.SIQDesignSystem_322a09;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 64,
      alignItems: 'start',
      marginBottom: 96
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "siq-enter-x",
    style: {
      paddingRight: 32
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '700 60px/1.25 var(--font-serif)',
      margin: '0 0 32px'
    }
  }, "Resurrecting the ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-sand)'
    }
  }, "Ancient City")), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: '0 0 24px'
    }
  }, "Our name is inspired by 'The Siq ' the majestic pathway in Petra that begins with a journey through stone and ends with the revelation of the Treasury. At Siq, we believe technology is the modern pathway to miracles. We don\u2019t just build software; we craft digital pathways that transport you from traditional reality to immersive experiences and a future you never imagined."), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: 0
    }
  }, "We set out to bridge this gap by pioneering a new standard in historical tourism. By blending meticulous archaeological research with cutting-edge Virtual Reality, we've created an immersive narrative that is both historically authentic and deeply moving.")), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: -16,
      background: 'linear-gradient(to top right,rgba(147,34,7,.2),transparent)',
      opacity: .5,
      filter: 'blur(40px)',
      borderRadius: 9999
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 24,
      overflow: 'hidden',
      boxShadow: 'var(--shadow-2xl-black)',
      border: '1px solid rgba(255,255,255,.1)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/images/siq-story.jpg",
    style: {
      width: '100%',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'var(--scrim-image)'
    }
  })))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,1fr)',
      gap: 32
    }
  }, /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "Target",
    iconSize: 40,
    titleSize: 24,
    padding: 40,
    hover: false,
    title: "Our Mission",
    description: "To preserve and promote Jordan's heritage through innovative digital storytelling."
  }), /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "Eye",
    iconSize: 40,
    titleSize: 24,
    padding: 40,
    hover: false,
    title: "Our Vision",
    description: "To be the leading provider of immersive historical experiences in the Middle East."
  }), /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "Rocket",
    iconSize: 40,
    titleSize: 24,
    padding: 40,
    hover: false,
    title: "Our Values",
    description: "Innovation, Historical Integrity, and Guest Satisfaction are at the heart of everything we do."
  })))));
}
window.AboutPage = AboutPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/About.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Contact.jsx
try { (() => {
function ContactPage() {
  const {
    ContactInfoCard,
    GlassCard,
    FormField,
    Button,
    Alert
  } = window.SIQDesignSystem_322a09;
  const [st, setSt] = React.useState('idle');
  const submit = e => {
    e.preventDefault();
    setSt('sending');
    setTimeout(() => {
      setSt('success');
      e.target.reset();
    }, 900);
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      marginBottom: 64
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '700 60px/1.25 var(--font-serif)',
      margin: '0 0 24px'
    }
  }, "Get in ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-red)'
    }
  }, "Touch")), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 20px/28px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, "Have questions or want to book a group session? We're here to help.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 2fr',
      gap: 48
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 32
    }
  }, /*#__PURE__*/React.createElement(ContactInfoCard, {
    icon: "Phone",
    title: "Call Us",
    value: "+962779988644"
  }), /*#__PURE__*/React.createElement(ContactInfoCard, {
    icon: "Mail",
    title: "Email Us",
    value: "info@siqexperiance.com"
  }), /*#__PURE__*/React.createElement(ContactInfoCard, {
    icon: "MapPin",
    title: "Visit Us",
    value: "Museum Area, Petra, Jordan"
  })), /*#__PURE__*/React.createElement(GlassCard, {
    padding: 40
  }, /*#__PURE__*/React.createElement("form", {
    onSubmit: submit,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, st === 'success' && /*#__PURE__*/React.createElement(Alert, null, "Your message has been sent successfully! We'll get back to you soon."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 24
    }
  }, /*#__PURE__*/React.createElement(FormField, {
    label: "Full Name",
    name: "name",
    placeholder: "John Doe",
    required: true
  }), /*#__PURE__*/React.createElement(FormField, {
    label: "Email Address",
    type: "email",
    name: "email",
    placeholder: "john@example.com",
    required: true
  })), /*#__PURE__*/React.createElement(FormField, {
    label: "Subject",
    as: "select",
    options: ['General Inquiry', 'Group Booking', 'B2B Partnership', 'Feedback']
  }), /*#__PURE__*/React.createElement(FormField, {
    label: "Message",
    as: "textarea",
    placeholder: "How can we help you?",
    required: true
  }), /*#__PURE__*/React.createElement(Button, {
    type: "submit",
    fullWidth: true,
    icon: st === 'sending' ? null : 'Send',
    disabled: st === 'sending'
  }, st === 'sending' ? 'Sending...' : 'Send Message')))))));
}
window.ContactPage = ContactPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Contact.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Games.jsx
try { (() => {
function GamesPage() {
  const {
    FilterChip,
    SearchInput,
    GameCard,
    Modal,
    Button,
    Icon
  } = window.SIQDesignSystem_322a09;
  const games = window.SIQ_GAMES || [];
  const [q, setQ] = React.useState('');
  const [cats, setCats] = React.useState([]);
  const [sel, setSel] = React.useState(null);
  const has = (g, c) => {
    const t = g.tags.map(x => x.toLowerCase()),
      m = (g.playerModes || []).map(x => x.toLowerCase());
    if (c === 'Single-player') return t.some(x => x.includes('single'));
    if (c === 'Multiplayer') return t.some(x => x.includes('multiplayer') || x.includes('co-op') || x.includes('pvp'));
    if (c === 'MR') return t.some(x => x === 'mixed reality' || x === 'mr');
    return m.some(x => x.includes(c.toLowerCase()));
  };
  const list = games.filter(g => (g.title + g.developer).toLowerCase().includes(q.toLowerCase()) && cats.every(c => has(g, c)));
  const tog = c => c === 'All' ? setCats([]) : setCats(p => p.includes(c) ? p.filter(x => x !== c) : [...p, c]);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 112,
      paddingBottom: 80,
      background: '#000',
      minHeight: '100vh'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      maxWidth: 768,
      margin: '0 auto 48px'
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '400 48px/1 var(--font-serif)',
      textTransform: 'uppercase',
      letterSpacing: '.05em',
      margin: '0 0 24px'
    }
  }, "VR Games ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-sand)'
    }
  }, "Platform")), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/28px var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: 0
    }
  }, "Explore our curated collection of immersive virtual reality experiences. Search, filter, and discover your next great adventure.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 32
    }
  }, ['All', 'Single-player', 'Multiplayer', 'MR', 'Sitting', 'Standing', 'Room Scale'].map(c => /*#__PURE__*/React.createElement(FilterChip, {
    key: c,
    label: c,
    selected: c === 'All' ? cats.length === 0 : cats.includes(c),
    onClick: () => tog(c)
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 672,
      margin: '0 auto 40px',
      padding: 16
    }
  }, /*#__PURE__*/React.createElement(SearchInput, {
    value: q,
    onChange: e => setQ(e.target.value)
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4,minmax(0,1fr))',
      gap: 24
    }
  }, list.length ? list.map(g => /*#__PURE__*/React.createElement(GameCard, {
    key: g.title,
    title: g.title,
    developer: g.developer,
    image: g.heroImage,
    rating: g.rating,
    tags: g.tags,
    platforms: g.platforms,
    onClick: () => setSel(g)
  })) : /*#__PURE__*/React.createElement("div", {
    style: {
      gridColumn: '1/-1',
      padding: '80px 0',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px var(--font-sans)',
      color: 'var(--siq-gray-400)'
    }
  }, "No games found matching your search criteria."), /*#__PURE__*/React.createElement(Button, {
    variant: "link",
    onClick: () => {
      setQ('');
      setCats([]);
    }
  }, "Clear search"))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 64,
      display: 'flex',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement(Button, {
    variant: "glow",
    size: "lg"
  }, "Explore More Games"))), /*#__PURE__*/React.createElement(Modal, {
    open: !!sel,
    onClose: () => setSel(null)
  }, sel && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: '60%',
      padding: 32
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: () => setSel(null),
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      color: 'var(--siq-gray-400)',
      marginBottom: 16,
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "ArrowLeft",
    size: 20
  }), "Back to Discover"), /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 12,
      overflow: 'hidden',
      background: '#000',
      border: '1px solid rgba(255,255,255,.1)',
      marginBottom: 16
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: sel.heroImage,
    style: {
      width: '100%',
      display: 'block',
      objectFit: 'contain'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,1fr)',
      gap: 12
    }
  }, (sel.screenshots || []).slice(0, 3).map(s => /*#__PURE__*/React.createElement("div", {
    key: s,
    style: {
      aspectRatio: '16/9',
      borderRadius: 8,
      overflow: 'hidden',
      background: '#000',
      border: '1px solid rgba(255,255,255,.1)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: s,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'contain'
    }
  }))))), /*#__PURE__*/React.createElement("div", {
    style: {
      width: '40%',
      padding: 32
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 36px/40px var(--font-sans)',
      margin: '0 0 8px'
    }
  }, sel.title), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/28px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: '0 0 24px'
    }
  }, sel.developer), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      background: 'var(--siq-rating-bg)',
      color: 'var(--siq-rating)',
      border: '1px solid var(--siq-rating-border)',
      padding: '6px 12px',
      borderRadius: 9999,
      font: '500 14px/20px var(--font-sans)',
      marginBottom: 32
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "Star",
    size: 16,
    fill: "currentColor"
  }), sel.rating), /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'rgba(255,255,255,.05)',
      border: '1px solid rgba(255,255,255,.1)',
      borderRadius: 12,
      padding: 20,
      marginBottom: 24,
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "Users",
    size: 20,
    color: "var(--siq-gray-400)"
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/20px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: '0 0 4px'
    }
  }, "Player Modes"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/1.625 var(--font-sans)',
      margin: 0
    }
  }, (sel.playerModes || []).join(', ') || 'Not specified'))), sel.releaseDate && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "Calendar",
    size: 20,
    color: "var(--siq-gray-400)"
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/20px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: '0 0 4px'
    }
  }, "Release Date"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/20px var(--font-sans)',
      margin: 0
    }
  }, sel.releaseDate)))), /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '700 18px/28px var(--font-sans)',
      margin: '0 0 16px'
    }
  }, "Tags & Categories"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, sel.tags.map(t => /*#__PURE__*/React.createElement("span", {
    key: t,
    style: {
      border: '1px solid rgba(255,255,255,.1)',
      background: 'rgba(255,255,255,.05)',
      color: 'var(--siq-gray-300)',
      font: '400 14px/20px var(--font-sans)',
      padding: '6px 12px',
      borderRadius: 4
    }
  }, t)))))));
}
window.GamesPage = GamesPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Games.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Home.jsx
try { (() => {
function HomePage({
  go
}) {
  const {
    Button,
    FeatureCard,
    StatBlock
  } = window.SIQDesignSystem_322a09;
  const W = {
    maxWidth: 1280,
    margin: '0 auto',
    padding: '0 32px'
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      position: 'relative',
      height: '90vh',
      minHeight: 640,
      display: 'flex',
      alignItems: 'center',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/images/hero-petra.jpg",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'var(--scrim-hero)'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      ...W,
      position: 'relative',
      width: '100%',
      boxSizing: 'border-box'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "siq-enter-x",
    style: {
      maxWidth: 672
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '700 72px/1.25 var(--font-serif)',
      margin: '0 0 24px'
    }
  }, "Relive the ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-sand)'
    }
  }, "Nabataean"), " Legacy"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 20px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: '0 0 32px'
    }
  }, "Step back in time with Jordan's most exclusive VR cinematic experience."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16
    }
  }, /*#__PURE__*/React.createElement(Button, {
    icon: "ArrowRight",
    onClick: () => go('Services')
  }, "Start Experience"), /*#__PURE__*/React.createElement(Button, {
    variant: "secondary",
    onClick: () => go('About')
  }, "Learn More"))))), /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: W
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      marginBottom: 64
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 36px/40px var(--font-serif)',
      margin: '0 0 16px'
    }
  }, "Why Choose SIQ Experience?"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-400)',
      maxWidth: 672,
      margin: '0 auto'
    }
  }, "We combine historical accuracy with the latest VR technology to provide an unforgettable journey.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,1fr)',
      gap: 32
    }
  }, /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "History",
    title: "Historical Accuracy",
    description: "Every detail of the ancient water systems and daily Nabataean life is meticulously researched."
  }), /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "Play",
    title: "Cinematic VR",
    description: "High-quality visual storytelling using Meta Quest 3S technology for total immersion."
  }), /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "ShieldCheck",
    title: "Safe & Clean",
    description: "Strict sterilization protocols for all equipment after every single use."
  })))), /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '80px 0',
      background: 'var(--siq-dark)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...W,
      display: 'grid',
      gridTemplateColumns: 'repeat(4,1fr)',
      gap: 32
    }
  }, /*#__PURE__*/React.createElement(StatBlock, {
    value: "2000+",
    label: "Years of History"
  }), /*#__PURE__*/React.createElement(StatBlock, {
    value: "8K",
    label: "VR Resolution"
  }), /*#__PURE__*/React.createElement(StatBlock, {
    value: "100%",
    label: "Immersive"
  }), /*#__PURE__*/React.createElement(StatBlock, {
    value: "Top",
    label: "Rated Activity"
  }))), /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      position: 'relative',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "https://images.unsplash.com/photo-1501232060322-aa873e6cff20?auto=format&fit=crop&q=80&w=2000",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      opacity: .3
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'var(--scrim-cta)'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      maxWidth: 896,
      margin: '0 auto',
      padding: '0 16px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 48px/1.25 var(--font-serif)',
      margin: '0 0 32px'
    }
  }, "Ready to witness the hidden wonders of Petra?"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 20px/28px var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: '0 0 40px'
    }
  }, "Join us for an edutainment experience that bridges the gap between history and technology."), /*#__PURE__*/React.createElement(Button, {
    onClick: () => go('Contact')
  }, "Book Your Session Now"))));
}
window.HomePage = HomePage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Home.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Partners.jsx
try { (() => {
function PartnersPage() {
  const {
    FeatureCard,
    CheckList,
    Icon
  } = window.SIQDesignSystem_322a09;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1280,
      margin: '0 auto',
      padding: '0 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      marginBottom: 80
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '700 60px/1.25 var(--font-serif)',
      margin: '0 0 24px'
    }
  }, "B2B Partnerships"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 20px/28px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      maxWidth: 768,
      margin: '0 auto'
    }
  }, "Elevate your guest experience and stand out in the competitive tourism market of Jordan.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 48,
      marginBottom: 96
    }
  }, /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "Building2",
    iconSize: 48,
    titleSize: 30,
    padding: 40,
    align: "left",
    hover: false,
    title: "For Hotels & Resorts"
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-300)',
      lineHeight: 1.625,
      margin: '8px 0 32px'
    }
  }, "Offer your guests a unique, high-value activity directly within your premises. The Siq Experience adds a layer of \"Edutainment\" that guests will remember and share."), /*#__PURE__*/React.createElement(CheckList, {
    items: ['Revenue sharing models', 'On-site installation options', 'Exclusive guest packages', 'Full operational support']
  })), /*#__PURE__*/React.createElement(FeatureCard, {
    icon: "TrendingUp",
    iconSize: 48,
    titleSize: 30,
    padding: 40,
    align: "left",
    hover: false,
    title: "For Travel Agencies"
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-300)',
      lineHeight: 1.625,
      margin: '8px 0 32px'
    }
  }, "Enhance your tour itineraries with a modern twist. Help your clients visualize the history before they walk the Siq."), /*#__PURE__*/React.createElement(CheckList, {
    items: ['Wholesale ticket pricing', 'Group booking management', 'Marketing materials provided', 'Priority scheduling']
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--siq-dark)',
      borderRadius: 24,
      padding: 48,
      textAlign: 'center',
      border: '1px solid rgba(255,255,255,.1)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'center',
      marginBottom: 32
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "Award",
    size: 64,
    color: "var(--siq-sand)"
  })), /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 30px/36px var(--font-serif)',
      margin: '0 0 24px'
    }
  }, "Join Our Growing Network"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-400)',
      maxWidth: 672,
      margin: '0 auto 40px'
    }
  }, "We are currently partnering with top-tier hotels and international agencies to bring this experience to every visitor in Petra."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 32,
      opacity: .5
    }
  }, ['PDTRA', 'Jordan Tourism Board', 'Luxury Resorts', 'Global Tours'].map(n => /*#__PURE__*/React.createElement("div", {
    key: n,
    style: {
      font: '700 24px/32px var(--font-serif)'
    }
  }, n)))))));
}
window.PartnersPage = PartnersPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Partners.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Services.jsx
try { (() => {
function ServicesPage({
  go
}) {
  const {
    Button,
    Icon,
    GlassCard,
    ChapterCard
  } = window.SIQDesignSystem_322a09;
  const W = {
    maxWidth: 1280,
    margin: '0 auto',
    padding: '0 32px'
  };
  const items = [['Film', 'Exclusive Content', 'A custom-made cinematic production that tells the other side of the story history.'], ['Cuboid', '3D Immersion', 'Experience the architectural wonders in 3d depth .'], ['Cpu', 'Latest Tech', 'Powered by Meta Quest 3S for crystal clear visuals and smooth performance.'], ['MonitorPlay', 'High Quality', '8K resolution 3d Cinematic Video.']];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...W,
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 64,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "siq-enter-x"
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      font: '700 60px/1.25 var(--font-serif)',
      margin: '0 0 32px'
    }
  }, "1.The ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-red)'
    }
  }, "siq experience")), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: '0 0 24px'
    }
  }, "it's not just a movie; it's a time machine. Using the latest Meta Quest 3S headsets, we transport you back to the golden age of the history."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, items.map(([i, t, d]) => /*#__PURE__*/React.createElement("div", {
    key: t,
    style: {
      display: 'flex',
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 4
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: i,
    color: "var(--siq-sand)"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    style: {
      font: '700 20px/28px var(--font-sans)',
      margin: '0 0 4px'
    }
  }, t), /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, d)))))), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      aspectRatio: '1',
      borderRadius: 16,
      overflow: 'hidden',
      border: '4px solid rgba(147,34,7,.2)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/images/vr-show.jpg",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      bottom: -24,
      right: -24,
      maxWidth: 320
    }
  }, /*#__PURE__*/React.createElement(GlassCard, {
    padding: 24
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 8
    }
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "HeartPulse",
    color: "var(--siq-red)"
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontWeight: 700
    }
  }, "Hygiene First")), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 14px/20px var(--font-sans)',
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, "We use medical-grade sterilization for every headset after every use. Your safety is our priority.")))))), /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: 'var(--siq-dark)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: W
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      marginBottom: 64
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 36px/40px var(--font-serif)',
      margin: '0 0 16px'
    }
  }, "What You'll Witness"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: 'var(--siq-gray-400)',
      margin: 0
    }
  }, "A glimpse into the chapters of our VR experience")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,1fr)',
      gap: 32
    }
  }, /*#__PURE__*/React.createElement(ChapterCard, {
    image: "../../assets/images/daily-life.jpeg",
    title: "Nabataeans Daily Life",
    capacity: "1 - 5 Persons per session",
    description: "Experience how the ancient city functioned in 106 AD. Watch trade caravans navigate the desert and observe artisans crafting everyday pottery."
  }), /*#__PURE__*/React.createElement(ChapterCard, {
    image: "../../assets/images/water-system.jpeg",
    title: "The Water System",
    comingSoon: true,
    description: "Discover how the Nabataeans mastered the desert by engineering complex channels and cisterns."
  }), /*#__PURE__*/React.createElement(ChapterCard, {
    image: "../../assets/images/architecture.jpeg",
    title: "The Architecture",
    comingSoon: true,
    description: "See the Treasury and the Monastery being carved directly into the rose-red sandstone."
  })))), /*#__PURE__*/React.createElement("section", {
    style: {
      padding: '96px 0',
      background: '#000',
      borderTop: '1px solid rgba(255,255,255,.1)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: W
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 672
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      font: '700 60px/1.25 var(--font-serif)',
      margin: '0 0 32px'
    }
  }, "2. ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--siq-red)'
    }
  }, "Custom"), " VR Productions"), /*#__PURE__*/React.createElement("p", {
    style: {
      font: '400 18px/1.625 var(--font-sans)',
      color: 'var(--siq-gray-300)',
      margin: '0 0 32px'
    }
  }, "we offer virtual reality production services tailored to your specific needs. Our team specializes in creating fully immersive ", /*#__PURE__*/React.createElement("strong", null, "360\xB0 and 180\xB0 cinematic presentations"), ", bringing your unique vision to life with cutting-edge VR technology."), /*#__PURE__*/React.createElement(Button, {
    onClick: () => go('Contact')
  }, "Contact Us")))));
}
window.ServicesPage = ServicesPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Services.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/games-data.js
try { (() => {
window.SIQ_GAMES = [{
  "title": "Exorcism Agency Mini",
  "developer": "AtomBits Studio",
  "heroImage": "https://static2.vrdb.app/images/2c04fc3a-7b0b-4637-8228-759ad03e2318.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.8★ (96 reviews)",
  "tags": ["Action", "Horror", "Multiplayer", "Puzzle", "Escape Room", "Spooky", "Co-op"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/2c04fc3a-7b0b-4637-8228-759ad03e2318.webp", "https://static2.vrdb.app/images/6762566f-4707-491d-97c4-42673183eb96.webp", "https://static2.vrdb.app/images/9a918d75-189b-48df-b7b3-38a666456e66.webp", "https://static2.vrdb.app/images/50411e9a-5d5e-4e54-b59c-4a6b19e7e58f.webp"],
  "playerModes": ["Standing", "Room Scale", "Sitting"]
}, {
  "title": "Battlegrounds",
  "developer": "Sinn Studio Inc.",
  "heroImage": "https://static2.vrdb.app/images/4e6aa037-3f3d-41e9-b3de-bfff7f786daf.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.5★ (1.5K reviews)",
  "tags": ["Action", "Fighting", "Sandbox", "Multiplayer", "Physics", "PvP", "Free to Play"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/4e6aa037-3f3d-41e9-b3de-bfff7f786daf.webp", "https://static2.vrdb.app/images/88b37914-1c4c-42f5-9f4a-c59fa6066570.webp", "https://static2.vrdb.app/images/dbb61e7d-f953-4755-a8a9-54281e3721a3.webp", "https://static2.vrdb.app/images/7103e1d3-6754-4834-9900-1812ed49344e.webp"],
  "playerModes": ["Standing", "Room Scale"]
}, {
  "title": "Yeeps",
  "developer": "Trass Games",
  "heroImage": "https://static2.vrdb.app/images/23e6d96f-0177-4c1b-a96b-96c3bf8488be.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.6★ (31.7K reviews)",
  "tags": ["Action", "Building", "Creative", "Multiplayer", "Sandbox", "Social", "Free to Play"],
  "releaseDate": "April 18, 2024",
  "screenshots": ["https://static2.vrdb.app/images/23e6d96f-0177-4c1b-a96b-96c3bf8488be.webp", "https://static2.vrdb.app/images/67a8a7fa-b726-41ce-864f-2c33f8cbef29.webp", "https://static2.vrdb.app/images/5ad4184c-928f-449d-81b8-e109cc1d3574.webp", "https://static2.vrdb.app/images/705edc37-e1a6-4e83-aeab-8cd6a72c9a26.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "POPULATION: ONE",
  "developer": "BigBox VR, Inc.",
  "heroImage": "https://static2.vrdb.app/images/cddd3c7b-06f4-49ba-baa9-e5635cb52dd9.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.3★ (17.0K reviews)",
  "tags": ["Action", "Shooter", "Battle Royale", "Multiplayer", "First-Person", "Free to Play", "PvP", "Team-Based", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/cddd3c7b-06f4-49ba-baa9-e5635cb52dd9.webp", "https://static2.vrdb.app/images/53e2d5e3-7820-4211-be92-ec3c19e2e796.webp", "https://static2.vrdb.app/images/2c65d45e-fe2c-4110-b9e6-3c5b71cde6d5.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "Devil's Roulette",
  "developer": "Bazooka Studio",
  "heroImage": "https://static2.vrdb.app/images/216799e7-0539-4c0b-b0b3-8960495f945b.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.8★ (57.6K reviews)",
  "tags": ["Party Game", "Multiplayer", "Singleplayer", "Gambling", "Dice", "Tabletop", "PvP", "Casual", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/216799e7-0539-4c0b-b0b3-8960495f945b.webp", "https://static2.vrdb.app/images/c815cb0b-ad3e-4737-814a-56ed3b4c516b.webp", "https://static2.vrdb.app/images/451171b1-8375-4b58-9297-57ac6e91c646.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "Gym Class",
  "developer": "IRL Studios",
  "heroImage": "https://static2.vrdb.app/images/2d69a698-96bf-47c4-a77a-ab863fcddbde.webp",
  "platforms": ["Meta Quest", "Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.8★ (52.8K reviews)",
  "tags": ["Sports", "Simulation", "Multiplayer", "Free to Play"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/2d69a698-96bf-47c4-a77a-ab863fcddbde.webp", "https://static2.vrdb.app/images/c211e4fa-92f2-4f62-bce3-15b31cba95b8.webp", "https://static2.vrdb.app/images/17124276-e42e-4d62-9098-2e13ce8ff1f6.webp"],
  "playerModes": ["Standing", "Room Scale"]
}, {
  "title": "VRChat",
  "developer": "VRChat Inc.",
  "heroImage": "https://static2.vrdb.app/images/310a75d1-ebc3-4dd0-8bff-46d99c36ef1f.webp",
  "platforms": ["Meta Quest", "Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "3.6★ (36.4K reviews)",
  "tags": ["Free to Play", "Multiplayer", "Massively Multiplayer", "Experience", "Immersive", "Character Customization", "Exploration", "Sandbox"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/310a75d1-ebc3-4dd0-8bff-46d99c36ef1f.webp", "https://static2.vrdb.app/images/5f2577b9-f9f7-42a1-b2ab-be3883fd8d66.webp", "https://static2.vrdb.app/images/54b5d364-1823-45f9-a643-c350dfc66f6a.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "VRFS - Football (Soccer) Simulator",
  "developer": "VRFS",
  "heroImage": "https://static2.vrdb.app/images/f8cd5c23-165c-443f-a9ba-de1e4a519af3.webp",
  "platforms": ["Meta Quest", "Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.8★ (32.7K reviews)",
  "tags": ["Simulation", "Football (Soccer)", "Multiplayer", "Co-op", "Singleplayer", "Physics", "Physics Based", "Competitive", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/f8cd5c23-165c-443f-a9ba-de1e4a519af3.webp", "https://static2.vrdb.app/images/a0f0bcd8-77be-453d-a195-3cdce5ab9669.webp", "https://static2.vrdb.app/images/31597d10-09d7-4518-8cdf-fcf03a4f9b8d.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "STARVAULT",
  "developer": "THEIA GAMES CORPORATION",
  "heroImage": "https://static2.vrdb.app/images/b08de191-f1b5-419d-936b-0a2b0771620e.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest 2"],
  "rating": "4.5★ (761 reviews)",
  "tags": ["MOBA", "Multiplayer", "Co-op", "Team-Based", "Competitive", "PvP", "Action", "Strategy"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/b08de191-f1b5-419d-936b-0a2b0771620e.webp", "https://static2.vrdb.app/images/214fc255-4098-4025-b3fb-b43d358ea466.webp", "https://static2.vrdb.app/images/35c9d02b-503d-45d4-99a0-f9c7c7f18826.webp"],
  "playerModes": ["Sitting", "Standing"]
}, {
  "title": "IRONSTRIKE",
  "developer": "E McNeill",
  "heroImage": "https://static2.vrdb.app/images/81b16bfd-2eb2-4add-b3bb-181747bf9a25.webp",
  "platforms": ["Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.5★ (2.1K reviews)",
  "tags": ["Multiplayer", "Co-op", "Singleplayer", "RPG", "Fighting", "Physics", "Swordplay", "Magic", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/81b16bfd-2eb2-4add-b3bb-181747bf9a25.webp", "https://static2.vrdb.app/images/77fe4903-586c-4b29-8e34-1807eb3d528c.webp", "https://static2.vrdb.app/images/199499f5-77e8-49a2-a967-9c8afd03575b.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}, {
  "title": "Tunnels",
  "developer": "Nomad Monkey Yazılım Oyun Ticaret A. Ş.",
  "heroImage": "https://static2.vrdb.app/images/1a12ad57-b470-4be5-ae2b-c9ffce891781.webp",
  "platforms": ["Meta Quest", "Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.2★ (308 reviews)",
  "tags": ["Horror", "Survival Horror", "Multiplayer", "Co-op", "Adventure", "Action", "First-Person", "Atmospheric", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/1a12ad57-b470-4be5-ae2b-c9ffce891781.webp", "https://static2.vrdb.app/images/b1cb5562-4164-403b-bab8-38ca79ca24b2.webp", "https://static2.vrdb.app/images/411550c9-a668-4d77-9bdc-212caeb58cfd.webp"],
  "playerModes": ["Sitting", "Standing"]
}, {
  "title": "Hyper Dash",
  "developer": "Triangle Factory",
  "heroImage": "https://static2.vrdb.app/images/f1031813-e57e-45a4-9f0e-7da6e22d6f8c.webp",
  "platforms": ["Meta Quest", "Meta Quest 3S", "Meta Quest 3", "Meta Quest Pro", "Meta Quest 2"],
  "rating": "4.5★ (3.6K reviews)",
  "tags": ["Action", "Shooter", "FPS", "Multiplayer", "Team-Based", "Fast-Paced", "Competitive", "Sci-fi", "Single-player"],
  "releaseDate": "January 1, 2024",
  "screenshots": ["https://static2.vrdb.app/images/f1031813-e57e-45a4-9f0e-7da6e22d6f8c.webp", "https://static2.vrdb.app/images/94659fc0-c4e0-44c6-b329-f2a6ae48f69f.webp", "https://static2.vrdb.app/images/b3c8c383-5e09-4efb-81c4-bc2869d53861.webp"],
  "playerModes": ["Sitting", "Standing", "Room Scale"]
}];
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/games-data.js", error: String((e && e.message) || e) }); }

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Icon = __ds_scope.Icon;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Alert = __ds_scope.Alert;

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Modal = __ds_scope.Modal;

__ds_ns.FilterChip = __ds_scope.FilterChip;

__ds_ns.FormField = __ds_scope.FormField;

__ds_ns.SearchInput = __ds_scope.SearchInput;

__ds_ns.Footer = __ds_scope.Footer;

__ds_ns.Navbar = __ds_scope.Navbar;

__ds_ns.ChapterCard = __ds_scope.ChapterCard;

__ds_ns.CheckList = __ds_scope.CheckList;

__ds_ns.ContactInfoCard = __ds_scope.ContactInfoCard;

__ds_ns.FeatureCard = __ds_scope.FeatureCard;

__ds_ns.GameCard = __ds_scope.GameCard;

__ds_ns.GlassCard = __ds_scope.GlassCard;

__ds_ns.StatBlock = __ds_scope.StatBlock;

})();

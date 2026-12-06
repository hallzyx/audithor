import { useEffect, useState } from 'react';

/** Icon from the brand sprite (`#aud-i-<name>`). */
export function Icon({ name, className = 'aud-icon' }: { name: string; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#aud-i-${name}`} />
    </svg>
  );
}

/** Injects the brand SVG sprite (own static resource, same origin). */
export function Sprite() {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    fetch('/brand/runes/sprite.svg')
      .then((r) => r.text())
      .then(setSvg)
      .catch(() => undefined); // without icons the UI keeps working
  }, []);
  // eslint-disable-next-line react/no-danger
  return <div id="aud-sprite" hidden aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

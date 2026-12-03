'use client';

/** Cocktail glassware with the real liquid colour and garnish of each drink on the menu. */
import * as THREE from 'three';
import type { HeldDrink } from '../lib/cosmetics';
import { BAR_MENU } from '../lib/progression';
import { MAT, standard, UNIT_BOX, UNIT_CYLINDER, UNIT_SPHERE } from './materials';

const GLASS = {
  tumbler: new THREE.CylinderGeometry(0.038, 0.034, 0.09, 20, 1, true),
  bowl: new THREE.CylinderGeometry(0.03, 0.012, 0.1, 20, 1, true),
  martini: new THREE.CylinderGeometry(0.05, 0.004, 0.05, 20, 1, true),
  cube: new THREE.BoxGeometry(0.026, 0.026, 0.026),
  slice: new THREE.CylinderGeometry(0.028, 0.028, 0.006, 16, 1, false, 0, Math.PI),
  pick: new THREE.CylinderGeometry(0.0018, 0.0018, 0.11, 6),
};

export const LIQUID: Record<HeldDrink, string> = {
  ...(Object.fromEntries(BAR_MENU.map((d) => [d.id, d.color])) as Record<string, string>),
  'champagne-flute': '#f1d378',
} as Record<HeldDrink, string>;

export const isStemmed = (drink: HeldDrink) =>
  drink === 'champagne-flute' || drink === 'gold-champagne' || drink === 'onyx-espresso';

/** The finishing touch on each drink, sitting at the glass's rim height. */
function Garnish({ drink, rim }: { drink: HeldDrink; rim: number }) {
  switch (drink) {
    case 'velvet-negroni':
      // A wheel of blood orange hooked on the rim.
      return (
        <group name="garnish:orange" position={[0.03, rim - 0.01, 0]} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <mesh geometry={GLASS.slice} material={standard({ color: '#ff7a1a', emissive: '#7a2a00', emissiveIntensity: 0.6, roughness: 0.5 })} />
        </group>
      );
    case 'onyx-espresso':
      // Three coffee beans floating on the crema.
      return (
        <group name="garnish:beans" position={[0, rim - 0.012, 0]}>
          {[0, 2.1, 4.2].map((a) => (
            <mesh key={a} geometry={UNIT_SPHERE} material={standard({ color: '#2a160b', roughness: 0.3, metalness: 0.2 })} position={[Math.sin(a) * 0.012, 0, Math.cos(a) * 0.012]} scale={[0.007, 0.004, 0.005]} />
          ))}
        </group>
      );
    case 'gold-champagne':
      return (
        <group name="garnish:berry" position={[0, rim - 0.06, 0]}>
          <mesh geometry={UNIT_SPHERE} material={standard({ color: '#c2183c', emissive: '#4a0612', emissiveIntensity: 0.7, roughness: 0.35 })} scale={0.009} />
        </group>
      );
    case 'crimson-old-fashioned':
      // A cherry and a twist of peel on a gold pick.
      return (
        <group name="garnish:cherry" position={[0.012, rim - 0.02, 0]} rotation={[0, 0, -0.35]}>
          <mesh geometry={GLASS.pick} material={standard({ color: '#d4af37', metalness: 0.95, roughness: 0.2 })} position={[0, 0.03, 0]} />
          <mesh geometry={UNIT_SPHERE} material={standard({ color: '#8e0a1c', emissive: '#3a0208', emissiveIntensity: 0.8, roughness: 0.15 })} position={[0, 0, 0]} scale={0.011} />
          <mesh geometry={UNIT_BOX} material={standard({ color: '#ff8c2a', emissive: '#5a2200', roughness: 0.5 })} position={[0, 0.045, 0]} rotation={[0, 0.6, 0.4]} scale={[0.05, 0.006, 0.012]} />
        </group>
      );
    case 'midnight-absinthe':
      // The slotted spoon and its sugar cube across the rim.
      return (
        <group name="garnish:spoon" position={[0, rim + 0.004, 0]}>
          <mesh geometry={UNIT_BOX} material={MAT.chrome} scale={[0.1, 0.002, 0.016]} />
          <mesh geometry={UNIT_BOX} material={standard({ color: '#f6f1e4', roughness: 0.9 })} position={[0, 0.008, 0]} scale={0.014} />
        </group>
      );
    default:
      return null;
  }
}

/** The glass in its own shape: flute, martini or rocks tumbler. Origin at its foot. */
export function DrinkGlass({ drink, fill = 1 }: { drink: HeldDrink; fill?: number }) {
  const liquid = standard({
    color: LIQUID[drink],
    emissive: LIQUID[drink],
    emissiveIntensity: 0.4,
    roughness: 0.15,
  });
  const level = Math.max(0.15, Math.min(1, fill));
  if (isStemmed(drink)) {
    const flute = drink !== 'onyx-espresso';
    return (
      <group name={`drink:${drink}`}>
        <mesh geometry={UNIT_CYLINDER} material={MAT.glass} position={[0, 0.003, 0]} scale={[0.027, 0.006, 0.027]} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.glass} position={[0, 0.04, 0]} scale={[0.004, 0.072, 0.004]} />
        <mesh geometry={flute ? GLASS.bowl : GLASS.martini} material={MAT.glass} position={[0, flute ? 0.125 : 0.1, 0]} />
        <mesh
          geometry={flute ? GLASS.bowl : GLASS.martini}
          material={liquid}
          position={[0, (flute ? 0.112 : 0.096) - (1 - level) * 0.03, 0]}
          scale={flute ? [0.85, 0.7 * level, 0.85] : [0.85, 0.8 * level, 0.85]}
        />
        <Garnish drink={drink} rim={flute ? 0.175 : 0.125} />
      </group>
    );
  }
  return (
    <group name={`drink:${drink}`}>
      <mesh geometry={GLASS.tumbler} material={MAT.glass} position={[0, 0.045, 0]} />
      <mesh geometry={UNIT_CYLINDER} material={liquid} position={[0, 0.026 * level, 0]} scale={[0.031, 0.046 * level, 0.031]} />
      <mesh geometry={GLASS.cube} material={MAT.glass} position={[0.004, 0.05 * level, 0.002]} rotation={[0.3, 0.7, 0.2]} />
      <Garnish drink={drink} rim={0.09} />
    </group>
  );
}

// Film-noir character art drawn as SVG. If you drop a real image at
// public/art/<role>.png (e.g. public/art/mafia.png) it replaces the drawing automatically.
import { getLang, t } from './i18n';
import type { JSX } from 'preact';
import { useId, useState } from 'preact/hooks';
import type { Role } from '../shared/types';
import { cls } from './util';

export const ROLE_COLOR: Record<Role, string> = {
  mafia: '#d0162b',
  godfather: '#d4af37',
  blackmailer: '#b23a2e',
  healer: '#2ec4b6',
  inspector: '#f4a24c',
  switcher: '#a259ff',
  suicide: '#ff6a1a',
  jester: '#8bd346',
  civilian: '#8fa3bf',
};

const imgStatus: Partial<Record<Role, 'ok' | 'missing'>> = {};

export function RoleArt({ role, thumb, detail }: { role: Role; thumb?: boolean; detail?: boolean }) {
  const [st, setSt] = useState(imgStatus[role]);
  return (
    <div class={cls('art', thumb && 'thumb')}>
      {st !== 'ok' && <RoleSvg role={role} detail={detail && !thumb} />}
      {st !== 'missing' && (
        <img
          src={`/art/${role}.png`}
          alt=""
          draggable={false}
          style={st === 'ok' ? '' : 'opacity:0'}
          onLoad={() => {
            imgStatus[role] = 'ok';
            setSt('ok');
          }}
          onError={() => {
            imgStatus[role] = 'missing';
            setSt('missing');
          }}
        />
      )}
    </div>
  );
}

/* ---------- shared shapes (300 x 400 canvas) ---------- */

const BODY = 'M18 400C26 334 62 300 108 287C121 283 129 275 133 262L167 262C171 275 179 283 192 287C238 300 274 334 282 400Z';
const NECK = 'M134 226h32v42h-32z';
const BRIM = 'M74 189C96 177 204 177 226 189C232 196 214 201 150 201C86 201 68 196 74 189Z';
const CROWN = 'M107 189C104 160 113 136 132 131C142 129 146 138 150 138C154 138 158 129 168 131C187 136 196 160 193 189Z';
const BAND = 'M106 178C130 183 170 183 194 178L194 189C170 193 130 193 106 189Z';
const CAP = 'M110 197C108 167 132 155 156 157C180 159 194 173 192 193C206 195 214 201 208 206C186 209 132 207 110 202Z';
const HAIR = 'M119 205C114 168 136 158 152 159C172 160 188 172 182 205C176 187 166 181 150 181C135 181 124 189 119 205Z';
const COLLAR = 'M112 300L126 236L142 266ZM188 300L174 236L158 266Z';
const SKYLINE =
  'M0 400V268H18V240H34V256H52V222H62V206H70V222H84V250H98V232H112V400ZM188 400V238H204V252H214V214H226V198H234V214H246V246H262V228H276V256H300V400Z';
const CROSS = 'M134 78H166V124H212V156H166V202H134V156H88V124H134Z';
const RAIN = Array.from({ length: 42 }, (_, i) => {
  const x = (i * 71) % 310;
  const y = (i * 113) % 400;
  return `M${x} ${y}l-4 ${12 + ((i * 7) % 16)}`;
}).join('');
const WINDOWS = [
  [22, 250], [26, 262], [40, 262], [66, 214], [66, 230], [88, 258], [102, 240],
  [208, 246], [218, 222], [230, 206], [230, 224], [250, 252], [266, 236], [280, 262],
];

// femme figure: narrower shoulders, slimmer neck, 1940s victory-roll waves, tilt hat + veil
const FEM_BODY = 'M40 400C46 344 80 312 116 300C128 296 134 286 137 272L163 272C166 286 172 296 184 300C220 312 254 344 260 400Z';
const FEM_NECK = 'M138 226h24v50h-24z';
const WAVES =
  'M152 158C140 145 116 146 112 166C110 178 106 194 111 210C115 224 106 238 110 252C114 266 129 268 133 258C127 256 125 248 129 240L140 214L150 200L160 214L171 240C175 248 173 256 167 258C171 268 186 266 190 252C194 238 185 224 189 210C194 194 190 178 188 168C185 148 164 146 152 158Z';
const PILLBOX = 'M146 148A21 6 0 0 1 188 148V159A21 6 0 0 1 146 159Z';
// bowler hat (blackmailer)
const BOWLER = 'M114 190C110 152 128 134 150 134C172 134 190 152 186 190Z';
const BOWLER_BRIM = 'M96 186C102 194 120 196 150 196C180 196 198 194 204 186C206 192 204 200 196 202C180 205 120 205 104 202C96 200 94 192 96 186Z';
const BOWLER_BAND = 'M113 178C130 182 170 182 187 178L187 190C170 193 130 193 113 190Z';
// jester cap: left / middle / right horns and the band
const J_L = 'M120 186C110 168 98 158 78 168C84 138 118 128 140 166Z';
const J_C = 'M136 168C134 140 142 120 160 108C154 128 158 148 166 168Z';
const J_R = 'M180 186C190 168 202 158 222 168C216 138 182 128 160 166Z';
const J_BAND = 'M114 200C112 190 116 180 124 176C140 170 160 170 176 176C184 180 188 190 186 200C168 193 132 193 114 200Z';
const JESTER = J_L + J_C + J_R + J_BAND;
const BELLS = [[78, 175], [162, 113], [222, 175]];
const RUFF =
  Array.from({ length: 28 }, (_, i) => {
    const t = (i / 28) * Math.PI * 2;
    const r = i % 2 ? 0.64 : 1;
    return `${i ? 'L' : 'M'}${(150 + Math.cos(t) * 58 * r).toFixed(1)} ${(268 + Math.sin(t) * 19 * r).toFixed(1)}`;
  }).join('') + 'Z';

type U = (k: string) => string;
type Hat = 'fedora' | 'bowler' | 'cap' | 'hair' | 'waves' | 'veil' | 'jester';
interface Spec {
  hat: Hat;
  collar?: boolean;
  /** femme silhouette (narrower body); also drops the shirt and lapels */
  fem?: boolean;
  /** no white shirt / lapels */
  noShirt?: boolean;
  coat?: [string, string];
  moon: string;
  band?: string;
  tie?: string;
  eyes?: string;
  back?: (u: U, a: string) => JSX.Element;
  body?: (u: U, a: string) => JSX.Element;
  front?: (u: U, a: string) => JSX.Element;
}

function Sil({ hat, collar, fem, fill }: { hat: Hat; collar?: boolean; fem?: boolean; fill: string }) {
  return (
    <g fill={fill}>
      <path d={fem ? FEM_BODY : BODY} />
      <path d={fem ? FEM_NECK : NECK} />
      <ellipse cx="150" cy="207" rx={fem ? 27 : 29} ry="35" />
      {collar && <path d={COLLAR} />}
      {hat === 'fedora' && (
        <>
          <path d={CROWN} />
          <path d={BRIM} />
        </>
      )}
      {hat === 'bowler' && (
        <>
          <path d={BOWLER} />
          <path d={BOWLER_BRIM} />
        </>
      )}
      {hat === 'cap' && <path d={CAP} />}
      {hat === 'hair' && <path d={HAIR} />}
      {(hat === 'waves' || hat === 'veil') && <path d={WAVES} />}
      {hat === 'veil' && <path d={PILLBOX} transform="rotate(-14 167 154)" />}
      {hat === 'jester' && <path d={JESTER} />}
    </g>
  );
}

const Fist = ({ x, y, a }: { x: number; y: number; a: string }) => (
  <ellipse cx={x} cy={y} rx="16" ry="18" fill="#1e1c26" stroke={a} stroke-opacity="0.5" stroke-width="1.5" />
);

const SPEC: Record<Role, Spec> = {
  mafia: {
    hat: 'fedora',
    moon: '#9c1622',
    band: '#7d0e18',
    tie: '#c8102e',
    eyes: '#ff2d45',
    front: (u, a) => (
      <g>
        <path d="M196 400L208 334L252 334L270 400Z" fill={u('fig')} />
        <rect x="205" y="326" width="48" height="11" rx="2" fill="#c9c2b2" />
        <rect x="216" y="212" width="15" height="84" rx="3" fill="#0d0d12" stroke={a} stroke-opacity="0.75" stroke-width="1.5" />
        <rect x="220" y="206" width="5" height="7" fill="#0d0d12" />
        <path d="M216 284C205 289 205 302 214 305" stroke="#0d0d12" stroke-width="4" fill="none" />
        <path d="M207 300C205 289 233 283 248 294L251 328L206 328Z" fill="#1e1c26" stroke={a} stroke-opacity="0.5" />
        <path
          d="M224 202C214 188 233 180 223 164C214 151 229 142 223 126"
          stroke="#ddd5c5"
          stroke-opacity="0.28"
          stroke-width="4"
          fill="none"
          stroke-linecap="round"
        />
      </g>
    ),
  },
  godfather: {
    hat: 'fedora',
    moon: '#e8d39a',
    band: '#b8962e',
    tie: '#111014',
    eyes: '#ffd75e',
    back: (_u, a) => (
      <g>
        <path d="M56 400V178C56 116 244 116 244 178V400Z" fill="#2b0c12" stroke={a} stroke-opacity="0.55" stroke-width="3" />
        <path d="M70 400V184C70 136 230 136 230 184V400" fill="none" stroke={a} stroke-opacity="0.25" stroke-width="1.5" />
        {[[90, 170], [150, 146], [210, 170], [80, 232], [220, 232]].map(([x, y]) => (
          <circle cx={x} cy={y} r="3" fill={a} opacity="0.4" />
        ))}
      </g>
    ),
    body: (u) => (
      <g clip-path={u('body')} stroke="#38343f" stroke-width="1.3">
        {Array.from({ length: 30 }, (_, i) => (
          <line x1={20 + i * 9} y1="250" x2={20 + i * 9} y2="400" />
        ))}
      </g>
    ),
    front: (u, a) => (
      <g>
        <g transform="translate(121 302)">
          <path d="M0 4C-8 10 -10 18 -4 22" stroke="#2f5d34" stroke-width="2.5" fill="none" />
          <path d="M-2 11l-9 3l5-8z" fill="#2f5d34" />
          <circle r="7.5" fill="#8f0d1c" />
          <circle r="4.8" cx="1" cy="-1" fill="#c81d34" />
          <circle r="2" cx="1.5" cy="-1.5" fill="#e8475b" />
        </g>
        <path d="M158 228L195 221L197 228L160 235Z" fill="#6b4423" />
        <rect x="166" y="225" width="5" height="8" fill={a} transform="rotate(-11 168 229)" />
        <circle cx="197" cy="224.5" r="10" fill="#ff7b2e" opacity="0.45" filter={u('blur')} />
        <circle cx="197" cy="224.5" r="4" fill="#ff8a3d" />
        <path
          d="M199 218C192 204 210 196 202 182C195 170 210 160 204 146C199 136 208 128 205 118"
          stroke="#ddd5c5"
          stroke-opacity="0.22"
          stroke-width="5"
          fill="none"
          stroke-linecap="round"
        />
      </g>
    ),
  },
  blackmailer: {
    hat: 'bowler',
    moon: '#e2cfc0',
    band: '#4a0c16',
    tie: '#6e1a14',
    eyes: '#ff5a47',
    // incriminating photos pegged on a line, tinted by the darkroom light
    back: (_u, a) => (
      <g>
        <path d="M-10 132C80 156 220 156 310 128" stroke="#8a8078" stroke-opacity="0.55" stroke-width="1.2" fill="none" />
        {[[42, 140, -7, 1], [258, 138, 8, 0]].map(([x, y, r, ring]) => (
          <g transform={`rotate(${r} ${x} ${y})`}>
            <rect x={x - 22} y={y} width="44" height="54" fill="#d9d1bd" />
            <rect x={x - 18} y={y + 4} width="36" height="38" fill="#3a2e30" />
            <g fill="#0d0b0c">
              <circle cx={x - 7} cy={y + 20} r="5" />
              <path d={`M${x - 17} ${y + 42}C${x - 15} ${y + 29} ${x + 1} ${y + 29} ${x + 3} ${y + 42}Z`} />
              <circle cx={x + 8} cy={y + 22} r="4.5" />
              <path d={`M${x - 1} ${y + 42}C${x + 1} ${y + 31} ${x + 15} ${y + 31} ${x + 17} ${y + 42}Z`} />
            </g>
            {ring ? <circle cx={x + 8} cy={y + 22} r="9" fill="none" stroke={a} stroke-width="1.8" /> : null}
            <rect x={x - 22} y={y} width="44" height="54" fill={a} opacity="0.22" />
            <rect x={x - 3} y={y - 6} width="6" height="13" rx="1" fill="#6b5a4a" />
          </g>
        ))}
      </g>
    ),
    front: (u, a) => (
      <g>
        {/* sealed envelope in the right hand */}
        <path d="M232 400L238 344L268 340L286 400Z" fill={u('fig')} />
        <g transform="rotate(-12 222 318)">
          <rect x="190" y="296" width="64" height="42" rx="2" fill="#d9d1bd" stroke="#8a8372" />
          <path d="M190 338L214 317M254 338L230 317" stroke="#b5ad99" fill="none" />
          <path d="M190 296L222 322L254 296" fill="none" stroke="#8a8372" stroke-width="1.5" />
          <circle cx="222" cy="322" r="16" fill={a} opacity="0.45" filter={u('blur')} />
          <path d="M211 318C210 310 218 308 222 310C228 308 235 312 233 319C236 325 231 333 224 332C218 335 210 330 212 325C208 323 209 320 211 318Z" fill="#8f1420" />
          <circle cx="222" cy="321.5" r="7" fill="none" stroke="#5a0810" stroke-width="1.5" />
          <g transform="translate(222 321.5) scale(0.075) translate(-150 -168)" fill="#5a0810">
            <path d={CROWN} />
            <path d={BRIM} />
          </g>
          <path d="M215 315a9 9 0 0 1 7-3.5" stroke="#e06a6a" stroke-opacity="0.7" stroke-width="1.5" fill="none" stroke-linecap="round" />
        </g>
        <Fist x={254} y={334} a={a} />
        {/* forearm raised, gloved finger to the lips: shh */}
        <path d="M137 277L165 283L124 400L84 400Z" fill={u('fig')} stroke={a} stroke-opacity="0.45" stroke-width="1.5" />
        <rect x="134" y="272" width="32" height="10" rx="2" fill="#c9c2b2" transform="rotate(14 150 277)" />
        <rect x="145" y="218" width="10" height="42" rx="5" fill="#1e1c26" stroke={a} stroke-opacity="0.85" stroke-width="1.6" />
        <path d="M148 223V238" stroke="#fff" stroke-opacity="0.25" stroke-width="1.5" stroke-linecap="round" />
        <path d="M136 264C133 250 144 245 151 247C161 245 169 252 166 265C163 276 140 278 136 264Z" fill="#1e1c26" stroke={a} stroke-opacity="0.6" stroke-width="1.5" />
        <path d="M141 256C146 254 156 254 161 256M140 263C146 261 156 261 162 263" stroke="#0b0a0e" stroke-width="1.4" fill="none" />
      </g>
    ),
  },
  healer: {
    hat: 'hair',
    coat: ['#4b5658', '#121718'],
    moon: '#e8e1cc',
    tie: '#1f9e93',
    back: (u, a) => (
      <g>
        <path d={CROSS} fill={a} opacity="0.55" filter={u('blur')} />
        <path d={CROSS} fill={a} fill-opacity="0.25" stroke={a} stroke-opacity="0.75" stroke-width="2" />
      </g>
    ),
    front: (_u, a) => (
      <g>
        <path d="M120 191C134 184 166 184 180 191" stroke="#7d8f90" stroke-width="3" fill="none" />
        <circle cx="150" cy="184" r="12" fill="#d5e6e4" stroke="#6f8483" stroke-width="2" />
        <circle cx="150" cy="184" r="4" fill="#20292a" />
        <path d="M143 178a9 9 0 0 1 10-3" stroke="#fff" stroke-opacity="0.7" stroke-width="2" fill="none" />
        <g stroke={a} stroke-width="1.8" fill={a} fill-opacity="0.18">
          <circle cx="138" cy="213" r="7.5" />
          <circle cx="162" cy="213" r="7.5" />
        </g>
        <path d="M145.5 213h9" stroke={a} stroke-width="1.8" />
        <circle cx="140" cy="211" r="1.6" fill="#fff" opacity="0.85" />
        <circle cx="164" cy="211" r="1.6" fill="#fff" opacity="0.85" />
        <path d="M131 262C121 300 135 333 150 341C165 333 179 300 169 262" stroke="#aebdbd" stroke-width="3.5" fill="none" />
        <circle cx="150" cy="345" r="8" fill="#cbd8d8" stroke="#6e8080" stroke-width="2" />
      </g>
    ),
  },
  inspector: {
    hat: 'fedora',
    collar: true,
    coat: ['#3d3123', '#0e0b08'],
    moon: '#e8e1cc',
    band: '#7a5524',
    tie: '#4a3420',
    back: (_u, a) => <path d="M-30 -20L80 -20L235 400L110 400Z" fill={a} opacity="0.08" />,
    front: (u, a) => (
      <g>
        <ellipse cx="137" cy="214" rx="4.5" ry="1.6" fill={a} />
        <path d="M206 400L214 318L250 312L268 400Z" fill={u('fig')} />
        <path d="M186 236L226 300" stroke="#3b2814" stroke-width="11" stroke-linecap="round" />
        <Fist x={230} y={306} a={a} />
        <circle cx="167" cy="213" r="27" fill={u('lens')} />
        <ellipse cx="167" cy="214" rx="11" ry="6.5" fill="#efe3c6" />
        <circle cx="167" cy="214" r="5" fill="#5a3b12" />
        <circle cx="167" cy="214" r="2.2" fill="#000" />
        <circle cx="169" cy="212" r="1.3" fill="#fff" />
        <circle cx="167" cy="213" r="27" fill="none" stroke="#b8925a" stroke-width="6" />
        <path d="M150 200a22 22 0 0 1 16-10" stroke="#fff" stroke-opacity="0.45" stroke-width="3" fill="none" stroke-linecap="round" />
      </g>
    ),
  },
  switcher: {
    hat: 'fedora',
    moon: '#e8e1cc',
    band: '#6b2fb3',
    tie: '#8a3ffc',
    back: (u, a) => (
      <g fill="none" stroke={a} stroke-linecap="round">
        <path d="M58 262C52 96 248 96 242 262" stroke-width="12" opacity="0.45" filter={u('blur')} />
        <path d="M58 262C52 96 248 96 242 262" stroke-width="4" opacity="0.9" />
        <path d="M242 262L233 249M242 262L251 250" stroke-width="4" />
        <rect x="30" y="200" width="52" height="72" rx="6" fill={a} stroke="none" opacity="0.5" filter={u('blur')} />
        <rect x="218" y="200" width="52" height="72" rx="6" fill={a} stroke="none" opacity="0.5" filter={u('blur')} />
      </g>
    ),
    front: (_u, a) => (
      <g>
        <path d="M117 206C127 196 142 198 150 206C158 198 173 196 183 206C181 220 166 224 158 215L150 212L142 215C134 224 119 220 117 206Z" fill={a} />
        <ellipse cx="136" cy="209" rx="6" ry="3" fill="#07070a" />
        <ellipse cx="164" cy="209" rx="6" ry="3" fill="#07070a" />
        <circle cx="137" cy="209" r="1.5" fill="#fff" />
        <circle cx="165" cy="209" r="1.5" fill="#fff" />
        <g transform="rotate(-14 56 236)">
          <rect x="33" y="204" width="46" height="64" rx="5" fill="#ece6d6" stroke={a} stroke-width="2" />
          <rect x="38" y="209" width="36" height="54" rx="3" fill="none" stroke="#bdb5a3" />
          <text x="56" y="246" text-anchor="middle" font-size="28" fill="#111">♠</text>
        </g>
        <g transform="rotate(14 244 236)">
          <rect x="221" y="204" width="46" height="64" rx="5" fill="#ece6d6" stroke={a} stroke-width="2" />
          <rect x="226" y="209" width="36" height="54" rx="3" fill="none" stroke="#bdb5a3" />
          <text x="244" y="246" text-anchor="middle" font-size="28" fill="#c1121f">♥</text>
        </g>
        <g fill="none" stroke={a} stroke-width="4" stroke-linecap="round">
          <path d="M250 330C236 392 64 392 50 330" />
          <path d="M50 330L45 345M50 330L60 342" />
        </g>
      </g>
    ),
  },
  suicide: {
    hat: 'fedora',
    moon: '#e8e1cc',
    band: '#b5460f',
    front: (u, a) => (
      <g>
        <ellipse cx="138" cy="212" rx="5" ry="2.6" fill={a} />
        <ellipse cx="162" cy="212" rx="5" ry="2.6" fill={a} />
        <circle cx="170" cy="250" r="95" fill={u('spark')} />
        <circle cx="150" cy="338" r="40" fill="#111116" stroke={a} stroke-opacity="0.55" stroke-width="2" />
        <path d="M123 322C128 307 141 300 154 300" stroke="#fff" stroke-opacity="0.22" stroke-width="6" fill="none" stroke-linecap="round" />
        <Fist x={106} y={342} a={a} />
        <Fist x={194} y={342} a={a} />
        <rect x="140" y="291" width="20" height="13" rx="2" fill="#2b2b31" />
        <path d="M150 291C150 276 160 269 172 260" stroke="#b89262" stroke-width="3.5" fill="none" />
        <circle cx="174" cy="257" r="22" fill={a} opacity="0.6" filter={u('blur')} />
        <g stroke="#ffd36b" stroke-width="2.2" stroke-linecap="round">
          {Array.from({ length: 8 }, (_, i) => {
            const t = (i * Math.PI) / 4;
            return (
              <line
                x1={174 + Math.cos(t) * 6}
                y1={257 + Math.sin(t) * 6}
                x2={174 + Math.cos(t) * 13}
                y2={257 + Math.sin(t) * 13}
              />
            );
          })}
        </g>
        <circle cx="174" cy="257" r="4" fill="#fff3c4" />
      </g>
    ),
  },
  jester: {
    hat: 'jester',
    noShirt: true,
    coat: ['#2b2236', '#0a080d'],
    moon: '#e8e1cc',
    // a stage spotlight and harlequin confetti
    back: (_u, a) => (
      <g>
        <path d="M118 -10H182L268 400H32Z" fill="#fff3d6" opacity="0.06" />
        <g opacity="0.6">
          {[[38, 128, 1], [66, 62, 0], [266, 176, 0], [26, 212, 1], [272, 240, 1], [108, 40, 1], [178, 30, 0], [44, 290, 0]].map(([x, y, g]) => (
            <path d={`M${x} ${y - 9}l6 9l-6 9l-6-9z`} fill={g ? a : '#7a4bb3'} />
          ))}
        </g>
      </g>
    ),
    // harlequin diamonds on the tunic
    body: (u, a) => (
      <g clip-path={u('body')} opacity="0.4">
        {Array.from({ length: 8 }, (_, j) =>
          Array.from({ length: 12 }, (_, i) => {
            const x = i * 30 + (j % 2) * 15 - 15;
            const y = 252 + j * 20;
            return <path d={`M${x} ${y - 20}l15 20l-15 20l-15-20z`} fill={j % 2 ? a : '#5b2a86'} />;
          }),
        )}
      </g>
    ),
    front: (u, a) => (
      <g>
        {/* motley cap with bells */}
        <path d={J_L} fill={a} opacity="0.55" />
        <path d={J_C} fill="#6a3aa0" opacity="0.7" />
        <path d={J_R} fill={a} opacity="0.55" />
        <path d={J_BAND} fill="#1b1622" stroke={a} stroke-opacity="0.6" stroke-width="1.5" />
        <g fill="#f3c76b">
          {[129, 150, 171].map((x) => (
            <path d={`M${x} 180l4 6l-4 6l-4-6z`} opacity="0.75" />
          ))}
        </g>
        {BELLS.map(([x, y]) => (
          <g>
            <circle cx={x} cy={y} r="10" fill="#f3c76b" opacity="0.35" filter={u('blur')} />
            <circle cx={x} cy={y} r="6" fill="#d9b24a" stroke="#7a5c1c" stroke-width="1" />
            <path d={`M${x - 3} ${y + 1.5}h6`} stroke="#4a3610" stroke-width="1.4" />
            <circle cx={x - 2} cy={y - 2} r="1.5" fill="#fff6d0" />
          </g>
        ))}
        {/* ruff collar */}
        <path d={RUFF} fill="#d9d1bd" stroke={a} stroke-opacity="0.7" stroke-width="1.2" />
        <ellipse cx="150" cy="266" rx="21" ry="6" fill="#0e0c12" />
        <path d="M137 234H163V266C155 270 145 270 137 266Z" fill="#17131d" />
        {/* grinning mask */}
        <path d="M124 199C124 193 136 191 150 195C164 191 176 193 176 199C178 215 174 231 162 239C156 243 144 243 138 239C126 231 122 215 124 199Z" fill="#ece6d6" />
        <path d="M127 201C130 197 140 196 148 199" stroke="#fff" stroke-opacity="0.6" stroke-width="1.5" fill="none" stroke-linecap="round" />
        <g fill="#07070a">
          <path d="M130 213C133 205 142 205 146 213C142 210 134 210 130 213Z" />
          <path d="M154 213C158 205 167 205 170 213C166 210 158 210 154 213Z" />
          <path d="M136 222C143 228 157 228 164 222C162 233 156 238 150 238C144 238 138 233 136 222Z" />
        </g>
        <path d="M141 228.5h18" stroke="#ece6d6" stroke-width="1" opacity="0.7" />
        <g fill={a}>
          <g filter={u('eyeglow')} opacity="0.9">
            <ellipse cx="138" cy="210" rx="4" ry="1.6" />
            <ellipse cx="162" cy="210" rx="4" ry="1.6" />
          </g>
          <path d="M168 218l2.5 4l-2.5 4l-2.5-4z" />
        </g>
        {/* the joker */}
        <path d="M214 400L220 344L250 340L262 400Z" fill={u('fig')} />
        <g transform="rotate(12 230 300)">
          <rect x="207" y="268" width="46" height="64" rx="5" fill="#ece6d6" stroke={a} stroke-width="2" />
          <rect x="212" y="273" width="36" height="54" rx="3" fill="none" stroke="#bdb5a3" />
          <g transform="translate(230 302) scale(0.24) translate(-150 -154)" fill="#5b2a86">
            <path d={JESTER} />
          </g>
          <text x="215" y="284" font-family="Georgia, serif" font-weight="700" font-size="9" fill="#5b2a86">
            J
          </text>
        </g>
        <Fist x={236} y={336} a={a} />
      </g>
    ),
  },
  civilian: {
    hat: 'cap',
    coat: ['#2a2f3a', '#0b0c10'],
    moon: '#c9ccd3',
    eyes: '#cfd8e6',
    back: (u) => (
      <g>
        <path d="M44 126L-10 400L150 400Z" fill="#ffe8a3" opacity="0.07" />
        <rect x="40" y="126" width="7" height="274" fill="#0b0b10" />
        <path d="M30 112h28l-5 16h-18z" fill="#15151c" stroke="#ffe8a3" stroke-opacity="0.4" />
        <circle cx="44" cy="124" r="20" fill="#ffe8a3" opacity="0.45" filter={u('blur')} />
        <circle cx="44" cy="124" r="5" fill="#fff4cf" />
      </g>
    ),
    front: (_u, a) => (
      <g>
        <g transform="rotate(-5 150 345)">
          <rect x="84" y="300" width="132" height="96" fill="#d9d1bd" stroke="#8a8372" />
          <text x="150" y="318" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="12" fill="#1b1b1b">
            THE DAILY CITY
          </text>
          <rect x="92" y="323" width="116" height="1.5" fill="#1b1b1b" />
          <text x="150" y="338" text-anchor="middle" font-family="Georgia, serif" font-weight="900" font-size="10.5" fill="#1b1b1b">
            MAFIA STRIKES AGAIN
          </text>
          <g fill="#7b7466">
            {Array.from({ length: 7 }, (_, i) => (
              <rect x="92" y={346 + i * 6} width="56" height="2.5" />
            ))}
          </g>
          <rect x="156" y="346" width="52" height="34" fill="#8f8878" />
        </g>
        <Fist x={86} y={352} a={a} />
        <Fist x={214} y={346} a={a} />
      </g>
    ),
  },
};

export function RoleSvg({ role, detail }: { role: Role; detail?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (k: string) => `${uid}${k}`;
  const u: U = (k) => `url(#${id(k)})`;
  const a = ROLE_COLOR[role];
  const sp = SPEC[role];
  const coat = sp.coat ?? ['#22202b', '#08080b'];
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" class="role-svg" aria-hidden="true">
      <defs>
        <linearGradient id={id('bg')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1a1822" />
          <stop offset="1" stop-color="#050507" />
        </linearGradient>
        <radialGradient id={id('glow')} cx="0.5" cy="0.42" r="0.6">
          <stop offset="0" stop-color={a} stop-opacity="0.42" />
          <stop offset="1" stop-color={a} stop-opacity="0" />
        </radialGradient>
        <linearGradient id={id('fig')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color={coat[0]} />
          <stop offset="1" stop-color={coat[1]} />
        </linearGradient>
        <radialGradient id={id('vig')} cx="0.5" cy="0.45" r="0.75">
          <stop offset="0.55" stop-color="#000" stop-opacity="0" />
          <stop offset="1" stop-color="#000" stop-opacity="0.85" />
        </radialGradient>
        <radialGradient id={id('lens')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color={a} stop-opacity="0.45" />
          <stop offset="1" stop-color={a} stop-opacity="0.12" />
        </radialGradient>
        <radialGradient id={id('spark')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color={a} stop-opacity="0.35" />
          <stop offset="1" stop-color={a} stop-opacity="0" />
        </radialGradient>
        <clipPath id={id('body')}>
          <path d={sp.fem ? FEM_BODY : BODY} />
        </clipPath>
        <pattern id={id('net')} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H5M0 0V5" stroke="#e6d3d8" stroke-opacity="0.45" stroke-width="0.7" fill="none" />
        </pattern>
        <filter id={id('blur')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id={id('eyeglow')} x="-100%" y="-300%" width="300%" height="700%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        {detail && (
          <filter id={id('grain')}>
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="table" tableValues="0 0.16" />
            </feComponentTransfer>
          </filter>
        )}
      </defs>

      <rect width="300" height="400" fill={u('bg')} />
      <circle cx="224" cy="92" r="60" fill={sp.moon} opacity="0.22" filter={u('blur')} />
      <circle cx="224" cy="92" r="33" fill={sp.moon} opacity="0.9" />
      <rect width="300" height="400" fill={u('glow')} />
      <path d={SKYLINE} fill="#0c0b11" />
      <g fill="#f3c76b" opacity="0.4">
        {WINDOWS.map(([x, y]) => (
          <rect x={x} y={y} width="4" height="6" />
        ))}
      </g>
      <path d={RAIN} stroke="#a9b3c7" stroke-opacity="0.13" stroke-width="1.2" />

      {sp.back?.(u, a)}

      {/* rim light, then the dark figure on top */}
      <g transform="translate(3 -2)" opacity="0.85">
        <Sil hat={sp.hat} collar={sp.collar} fem={sp.fem} fill={a} />
      </g>
      <Sil hat={sp.hat} collar={sp.collar} fem={sp.fem} fill={u('fig')} />
      {sp.body?.(u, a)}
      {!sp.fem && !sp.noShirt && (
        <>
          <path d="M135 263L150 336L165 263Z" fill="#c9c2b2" />
          <path d="M133 262L118 298L148 346M167 262L182 298L152 346" stroke="#3a3846" stroke-width="2" fill="none" />
        </>
      )}
      {sp.tie && (
        <g fill={sp.tie}>
          <path d="M145 264h10l-2 8h-6z" />
          <path d="M146.5 271h7l4 30l-7.5 20l-7.5-20z" />
        </g>
      )}
      {sp.hat === 'fedora' && sp.band && <path d={BAND} fill={sp.band} />}
      {sp.hat === 'bowler' && sp.band && <path d={BOWLER_BAND} fill={sp.band} />}
      {sp.eyes && (
        <g fill={sp.eyes}>
          <g filter={u('eyeglow')} opacity="0.9">
            <ellipse cx="138" cy="213" rx="5" ry="2" />
            <ellipse cx="162" cy="213" rx="5" ry="2" />
          </g>
          <ellipse cx="138" cy="213" rx="4" ry="1.5" />
          <ellipse cx="162" cy="213" rx="4" ry="1.5" />
        </g>
      )}

      {sp.front?.(u, a)}

      <path d={RAIN} transform="translate(17 31)" stroke="#a9b3c7" stroke-opacity="0.08" stroke-width="1" />
      <rect width="300" height="400" fill={u('vig')} />
      {detail && <rect width="300" height="400" filter={u('grain')} />}
    </svg>
  );
}

/** Back of a role card (before it's flipped). */
export function CardBack() {
  const gold = '#d4af37';
  const ar = getLang() === 'ar';
  return (
    <svg viewBox="0 0 300 460" preserveAspectRatio="xMidYMid slice" class="role-svg" aria-hidden="true">
      <rect width="300" height="460" fill="#0c0b10" />
      <g stroke={gold} fill="none">
        <rect x="14" y="14" width="272" height="432" rx="10" stroke-width="2" />
        <rect x="24" y="24" width="252" height="412" rx="6" stroke-opacity="0.4" />
        <g stroke-opacity="0.18">
          {Array.from({ length: 13 }, (_, i) => (
            <path d={`M150 216L${24 + i * 21} 24M150 216L${24 + i * 21} 436`} />
          ))}
        </g>
        <circle cx="150" cy="206" r="72" fill="#0c0b10" stroke-width="2" />
        <circle cx="150" cy="206" r="62" stroke-opacity="0.45" />
      </g>
      <g fill={gold} transform="translate(0 32)">
        <path d={CROWN} />
        <path d={BRIM} />
      </g>
      <path d={BAND} transform="translate(0 32)" fill="#0c0b10" opacity="0.6" />
      <text x="150" y="348" text-anchor="middle" fill={gold} font-family="'Playfair Display', 'Amiri', Georgia, serif" font-weight="900" font-size="34" letter-spacing={ar ? 0 : 8}>
        {t('MAFIA')}
      </text>
      <text x="150" y="378" text-anchor="middle" fill={gold} opacity="0.7" font-family="Inter, 'Cairo', sans-serif" font-size={ar ? 14 : 11} letter-spacing={ar ? 0 : 4}>
        {t('TAP TO REVEAL')}
      </text>
    </svg>
  );
}

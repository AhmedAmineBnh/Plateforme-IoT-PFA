/** Maison connectée animée : décor de la page de connexion, ignoré par les lecteurs d'écran. */

const buildings = [
  [0, 150], [95, 230], [170, 120], [265, 190], [350, 260], [430, 140], [540, 210], [625, 110], [715, 240],
  [800, 160], [890, 280], [970, 180], [1065, 130], [1150, 220], [1235, 170], [1320, 250],
] as const;
const stars = [
  [60, 90], [190, 210], [310, 60], [455, 150], [610, 50], [700, 190], [835, 95], [960, 40], [1090, 160], [1210, 70], [1330, 200], [1400, 50],
] as const;

export function NightCity() {
  return (
    <svg className="night-city" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {stars.map(([x, y], index) => (
        <circle key={x} className="scene-star" cx={x} cy={y} r={index % 3 === 0 ? 2.6 : 1.7} fill="#dbe7ff"
          style={{ animationDelay: `${index * -0.7}s` }} />
      ))}
      {buildings.map(([x, height], index) => (
        <g key={x}>
          <rect x={x} y={800 - height} width="86" height={height} fill={index % 2 ? '#15305f' : '#122a55'} />
          {[0, 1, 2, 3, 4, 5].map((spot) => {
            const y = 800 - height + 20 + spot * 30;
            const lit = (index * 5 + spot * 3) % 4 === 0;
            return y < 770 && <rect key={spot} x={x + 14 + ((spot + index) % 3) * 22} y={y} width="12" height="14" rx="2"
              fill={lit ? '#ffd27a' : '#25457f'} />;
          })}
        </g>
      ))}
    </svg>
  );
}

function Badge({ x, y, text, color, width = 88 }: { x: number; y: number; text: string; color: string; width?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={width} height="28" rx="14" fill="#fff" />
      <circle cx="15" cy="14" r="5" fill={color} />
      <text x="27" y="19.5" fontSize="15" fontWeight="700" fill="#14233f">{text}</text>
    </g>
  );
}

function ServerRoom() {
  return (
    <g transform="translate(128 138)">
      <rect width="248" height="160" fill="#24498f" />
      {[18, 82].map((x, rack) => (
        <g key={x}>
          <rect x={x} y="34" width="54" height="126" rx="5" fill="#0d1f40" />
          {[0, 1, 2, 3, 4].map((unit) => (
            <g key={unit}>
              <rect x={x + 6} y={42 + unit * 22} width="42" height="16" rx="3" fill="#1c3768" />
              <circle className="scene-led" cx={x + 14} cy={50 + unit * 22} r="3" fill="#4be3a0"
                style={{ animationDelay: `${(unit + rack * 2) * -0.37}s` }} />
              <circle className="scene-led" cx={x + 23} cy={50 + unit * 22} r="3" fill="#5fb4ff"
                style={{ animationDelay: `${(unit * 2 + rack) * -0.53}s` }} />
            </g>
          ))}
        </g>
      ))}
      <rect x="174" y="36" width="34" height="42" rx="6" fill="#fff" />
      {[46, 53, 60, 67].map((y) => <path key={y} d={`M181 ${y}h20`} stroke="#8fa9d8" strokeWidth="3" strokeLinecap="round" />)}
      <Badge x={147} y={92} text="23,4 °C" color="#f0762b" />
    </g>
  );
}

function Kitchen() {
  return (
    <g transform="translate(384 138)">
      <rect width="248" height="160" fill="#f7dcae" />
      <rect x="14" y="18" width="48" height="36" rx="4" fill="#d9975a" /><rect x="66" y="18" width="48" height="36" rx="4" fill="#d9975a" />
      <rect y="112" width="248" height="48" fill="#b9733c" /><rect y="106" width="248" height="9" fill="#fff4e0" />
      <path d="M62 112v48M124 112v48M186 112v48" stroke="#9c5d2d" strokeWidth="2" />
      {[72, 86, 100].map((x, index) => (
        <path key={x} className="scene-steam" d={`M${x} 78q-6-8 0-15t0-14`} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"
          style={{ animationDelay: `${index * -0.8}s` }} />
      ))}
      <path d="M62 82h48v17a7 7 0 0 1-7 7H69a7 7 0 0 1-7-7z" fill="#3e5f9e" /><path d="M54 86h8M110 86h8" stroke="#3e5f9e" strokeWidth="5" strokeLinecap="round" />
      <path d="M164 14h52v7a13 13 0 0 1-13 13h-26a13 13 0 0 1-13-13z" fill="#fff" stroke="#14233f" strokeWidth="2" />
      <circle className="scene-led" cx="190" cy="24" r="4.5" fill="#16a765" />
      <Badge x={142} y={46} text="320 ppm" color="#d98a00" width={96} />
    </g>
  );
}

function LivingRoom() {
  return (
    <g transform="translate(128 306)">
      <rect width="248" height="160" fill="#4a3a86" />
      <rect x="18" y="22" width="62" height="52" rx="4" fill="#16264e" /><circle cx="60" cy="38" r="8" fill="#ffeab0" />
      <path d="M49 22v52M18 48h62" stroke="#7a69ba" strokeWidth="3" />
      <g className="scene-lamp-light">
        <path d="M182 50 128 160h112z" fill="#ffd970" opacity="0.38" /><circle cx="186" cy="44" r="38" fill="#ffd970" opacity="0.3" />
      </g>
      <path d="M186 54v98M170 156h32" stroke="#f3eaff" strokeWidth="5" strokeLinecap="round" />
      <path d="M172 26h28l11 29h-50z" fill="#ffe08a" />
      <path d="M20 104a10 10 0 0 1 10-10h84a10 10 0 0 1 10 10v20H20z" fill="#ef7f6b" />
      <rect x="12" y="116" width="120" height="32" rx="9" fill="#e0614e" /><path d="M26 148v10M118 148v10" stroke="#2b2057" strokeWidth="5" />
      <Badge x={88} y={14} text="ON" color="#16a765" width={62} />
    </g>
  );
}

function Workshop() {
  return (
    <g transform="translate(384 306)">
      <rect width="248" height="160" fill="#a9ddd3" />
      <path d="M72 78v76M48 156h48" stroke="#14233f" strokeWidth="7" strokeLinecap="round" />
      <circle cx="72" cy="66" r="44" fill="#f4fffc" stroke="#14233f" strokeWidth="5" />
      <g className="scene-fan">
        {[0, 90, 180, 270].map((angle) => (
          <path key={angle} d="M72 66c-15-8-15-29 0-36 11 8 11 24 0 36z" fill="#1d5bd8" transform={`rotate(${angle} 72 66)`} />
        ))}
      </g>
      <circle cx="72" cy="66" r="7" fill="#14233f" />
      <rect x="140" y="104" width="100" height="10" rx="3" fill="#8a5a33" /><path d="M150 114v46M230 114v46" stroke="#8a5a33" strokeWidth="7" />
      <rect x="164" y="80" width="52" height="24" rx="4" fill="#d63d3d" /><path d="M180 80v-8h20v8" fill="none" stroke="#14233f" strokeWidth="4" />
      <Badge x={146} y={22} text="75 %" color="#1d5bd8" width={76} />
    </g>
  );
}

// Du capteur de chaque pièce jusqu'au concentrateur, dans le toit.
const dataPaths = ['M319 174V150H380V100', 'M574 153V150H380V100', 'M314 332V302H380V100', 'M456 328V302H380V100'];

export function LoginScene() {
  return (
    <svg className="login-scene" viewBox="66 -28 628 514" aria-hidden="true">
      <path d="M380 40V16" stroke="#dbe7ff" strokeWidth="5" strokeLinecap="round" />
      {[14, 26, 38].map((radius, index) => (
        <path key={radius} className="scene-wave" d={`M${380 - radius} ${18 - radius * 0.3}a${radius} ${radius} 0 0 1 ${radius * 2} 0`}
          fill="none" stroke="#6bb2ff" strokeWidth="4" strokeLinecap="round" style={{ animationDelay: `${index * 0.35}s` }} />
      ))}
      <rect x="120" y="130" width="520" height="344" rx="4" fill="#e9f0ff" />
      <path d="M92 132 380 36l288 96z" fill="#1d5bd8" strokeLinejoin="round" stroke="#1d5bd8" strokeWidth="8" />
      <ServerRoom /><Kitchen /><LivingRoom /><Workshop />
      {dataPaths.map((path, index) => (
        <g key={path} fill="none" strokeLinejoin="round">
          <path d={path} stroke="#0f2347" strokeWidth="7" />
          <path className="scene-data" d={path} stroke="#67e0ff" strokeWidth="3.5" strokeLinecap="round"
            style={{ animationDelay: `${index * -0.4}s` }} />
        </g>
      ))}
      <circle className="scene-hub" cx="380" cy="92" r="27" fill="#67e0ff" /><circle cx="380" cy="92" r="23" fill="#fff" />
      <g fill="#1d5bd8" stroke="#1d5bd8" strokeWidth="3">
        <path d="m380 92-9-9m9 9 9-9m-9 9v12" /><circle cx="380" cy="92" r="4" /><circle cx="370" cy="82" r="2.5" />
        <circle cx="390" cy="82" r="2.5" /><circle cx="380" cy="105" r="2.5" />
      </g>
      <path d="M70 478h620" stroke="#2f855f" strokeWidth="12" strokeLinecap="round" />
      {[92, 668].map((x) => (
        <g key={x}><path d={`M${x} 474v-50`} stroke="#8a5a33" strokeWidth="7" /><circle cx={x} cy="410" r="21" fill="#35a474" /><circle cx={x - 7} cy="402" r="11" fill="#4fc18f" /></g>
      ))}
    </svg>
  );
}

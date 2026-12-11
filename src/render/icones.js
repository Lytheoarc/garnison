// Icônes dessinées (direction artistique, étape 12) : des silhouettes pleines, à l'encre, à la place
// des emojis. Chaque glyphe est un tracé SVG sur une grille de 24 ; il sert tel quel dans la page
// (balise svg) et sur le canvas (Path2D). Les données gardent leurs emojis (capacites.tsv,
// monde.json, journal) : SIGNES dit quel glyphe remplace chacun. Tout est tracé ici, rien n'est
// repris d'un jeu ou d'une banque d'icônes.

export const GLYPHES = {
  etoile: 'M12 1l2.600 8.400L23 12l-8.400 2.600L12 23l-2.600-8.400L1 12l8.400-2.600z',
  eclair: 'M14 1L4 14h6l-2 9 12-14h-7z',
  bougie: 'M12 1c2 3 3 4 3 6a3 3 0 01-6 0c0-2 1-3 3-6zM9 11h6v10H9zM6 21h12v2H6z',
  priere: 'M12 1.500c3 0 5 .900 5 2s-2 2-5 2-5-.900-5-2 2-2 5-2zm0 1.200c-1.700 0-3 .400-3 .800s1.300.800 3 .800 3-.400 3-.800-1.300-.800-3-.800zM12 8a3 3 0 110 6 3 3 0 010-6zM6 23c0-5 2-8 6-8s6 3 6 8z',
  mains: 'M7 11V5a1.500 1.500 0 013 0v5h.500V3a1.500 1.500 0 013 0v7h.500V4.500a1.500 1.500 0 013 0V11h.500V7.500a1.500 1.500 0 013 0V15c0 5-3 8-7.500 8S6 20 4 16l-1.600-3.200a1.600 1.600 0 012.800-1.500z',
  bouclier: 'M12 1l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V4z',
  mur: 'M2 4h20v4H2zM2 10h9v4H2zM13 10h9v4h-9zM2 16h20v4H2z',
  fleches: 'M1 12l6-6v4h10V6l6 6-6 6v-4H7v4z',
  cycle: 'M12 3a9 9 0 018.500 6H23l-4 5-4-5h2.600A6 6 0 006.500 9.600L4 8a9 9 0 018-5zM1 15l4-5 4 5H6.400a6 6 0 0011.100-.600L20 16a9 9 0 01-16.500-1z',
  drapeau: 'M5 1h2v22H5zM8 3h12l-3 4.500 3 4.500H8z',
  marteau: 'M3 4h12v6H3zM8 10h3v13H8zM15 5h4l2 2-2 2h-4z',
  medaille: 'M7 1h10l-3 8h-4zM12 9a7 7 0 110 14 7 7 0 010-14zm0 3l-1.500 2.600-3 .500 2.200 2-.600 3L12 18.700l2.900 1.400-.600-3 2.200-2-3-.500z',
  trophee: 'M6 2h12v2h4c0 5-2 8-5 8.500-1 1.500-2 2.500-3.500 3V19h3v3h-9v-3h3v-3.500c-1.500-.500-2.500-1.500-3.500-3C4 12 2 9 2 4h4zm-1.800 4c.300 2 1 3.500 2 4.200-.200-1-.200-2.500-.200-4.200zm15.600 0h-1.800c0 1.700 0 3.200-.200 4.200 1-.700 1.700-2.200 2-4.200z',
  cible: 'M12 1a11 11 0 110 22 11 11 0 010-22zm0 3a8 8 0 100 16 8 8 0 000-16zm0 3a5 5 0 110 10 5 5 0 010-10zm0 3a2 2 0 100 4 2 2 0 000-4z',
  crochet: 'M11 1h2v13h-2zM9 3h6v2H9zM12 23c-5 0-8-3-8-8l-2 1 3-6 4 5-2-.500c0 3 2 5 5 5s5-2 5-5l-2 .500 4-5 3 6-2-1c0 5-3 8-8 8z',
  cor: 'M2 9h4l12-6v18L6 15H2zM20 8c2 1 2 7 0 8z',
  sommeil: 'M3 4h8v2l-5 6h5v2H3v-2l5-6H3zM13 11h8v2l-5 6h5v2h-8v-2l5-6h-5z',
  pluie: 'M7 13a5 5 0 01.500-10 6 6 0 0111 1.500A4.500 4.500 0 0118 13zM7 16l-2 5h2l2-5zM12 16l-2 5h2l2-5zM17 16l-2 5h2l2-5z',
  bombe: 'M10 7a8 8 0 110 16 8 8 0 010-16zM12 7l2-4h4v2h-2.500L14 8zM19 1l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
  pied: 'M8 1h7v11l5 3c1.500 1 2 2 2 4v1H4v-5c0-2 4-3 4-6zM4 21h18v2H4z',
  pioche: 'M2 8c6-6 14-6 20 0l-2 1.500c-5-4-11-4-16 0zM11 6h2v17h-2z',
  tonneau: 'M6 2h12c2 4 2 16 0 20H6C4 18 4 6 6 2zM5 7h14v1.500H5zM5 15.500h14V17H5z',
  trou: 'M12 8c6 0 10 2 10 5s-4 5-10 5S2 16 2 13s4-5 10-5zm0 2.500c-4 0-7 1-7 2.500 0 .800 1 1.500 2.500 2 0-1 2-2 4.500-2s4.500 1 4.500 2c1.500-.500 2.500-1.200 2.500-2 0-1.500-3-2.500-7-2.500z',
  bourse: 'M9 2h6l-1.500 4h-3zM10 7h4c4 3 6 7 6 11 0 3-2 5-8 5s-8-2-8-5c0-4 2-8 6-11z',
  piece: 'M12 2a10 10 0 110 20 10 10 0 010-20zm0 3a7 7 0 100 14 7 7 0 000-14zm-1 3h2v8h-2z',
  feuille: 'M21 3c0 10-4 16-12 17l-4 3-1.500-1.500L6 19C5 11 11 4 21 3zM8 17c2-5 5-8 9-10-5 1-9 5-9 10z',
  vent: 'M2 8h12a3 3 0 10-3-3h2a1 1 0 111 1H2zM2 12h17a3.500 3.500 0 11-3.500 3.500h2A1.500 1.500 0 1019 14H2zM2 16h9a2.500 2.500 0 11-2.500 2.500h2a.500.500 0 10.500-.500H2z',
  epingle: 'M12 1a7 7 0 017 7c0 5-7 15-7 15S5 13 5 8a7 7 0 017-7zm0 4a3 3 0 100 6 3 3 0 000-6z',
  arc: 'M5 2c9 2 14 8 15 17l-2 .300C17 12 13 6 4.500 4zM3 21L17 7l-1-3h4v4l-3-1L3.700 21.700z',
  oeil: 'M12 5c5 0 9 3 11 7-2 4-6 7-11 7S3 16 1 12c2-4 6-7 11-7zm0 2.500a4.500 4.500 0 100 9 4.500 4.500 0 000-9zm0 2.500a2 2 0 110 4 2 2 0 010-4z',
  loupe: 'M10 2a8 8 0 016.300 12.900l5.400 5.400-2 2-5.400-5.400A8 8 0 1110 2zm0 3a5 5 0 100 10 5 5 0 000-10z',
  rocher: 'M3 20l2-9 5-6 6 1 5 8-1 6z',
  masque: 'M4 3h16v8c0 6-3 10-8 10s-8-4-8-10zm3 4v2.500h4V7zm6 0v2.500h4V7zm-5 7c1 2.500 2.500 3.500 4 3.500s3-1 4-3.500z',
  flamme: 'M12 1c1 4 6 7 6 13a6 6 0 01-12 0c0-3 1.500-5 3-6 0 2 1 3 2 3 0-4-1-6 1-10zm0 13c-1.500 1.500-2 2.500-2 4a2 2 0 004 0c0-1.500-.500-2.500-2-4z',
  marmite: 'M3 9h18v3c0 6-3 10-9 10S3 18 3 12zM1 7h22v2H1zM8 1c1 1.500-1 2.500 0 4.500h1.500c-1-2 1-3 0-4.500zM13 1c1 1.500-1 2.500 0 4.500h1.500c-1-2 1-3 0-4.500z',
  pain: 'M4 8a5 5 0 015-5h6a5 5 0 015 5c0 2-1 3-2 3.500V20H6v-8.500C5 11 4 10 4 8z',
  rat: 'M2 15c0-5 4-8 9-8 2 0 3 .500 4 1l3-3 1 4c2 1 4 3 4 5l-3 1H9c-2 0-3 1-5 1.500-1 0 0-1 1-1.500-2-.500-3-1-3-3zm15-3.500a1 1 0 100 2 1 1 0 000-2zM3 19c-2 0-2 3 2 3h6v-1.200H5c-2 0-2-.600 0-.600z',
  brume: 'M2 6c3-2 5-2 8 0s5 2 8 0l4-1v2.500l-4 1c-3 2-5 2-8 0s-5-2-8 0zM2 12c3-2 5-2 8 0s5 2 8 0l4-1v2.500l-4 1c-3 2-5 2-8 0s-5-2-8 0zM2 18c3-2 5-2 8 0s5 2 8 0l4-1v2.500l-4 1c-3 2-5 2-8 0s-5-2-8 0z',
  bulles: 'M8 9a6 6 0 110 12A6 6 0 018 9zm0 2.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM17 2a4 4 0 110 8 4 4 0 010-8zm0 2a2 2 0 100 4 2 2 0 000-4zM19 14a2.500 2.500 0 110 5 2.500 2.500 0 010-5z',
  escargot: 'M14 6a7 7 0 110 14H3c-1.500 0-2-1.500-1-2.500L5 15V7c0-1 1-2 2-2v8l1 1a7 7 0 016-8zm0 3.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM4 2h1.500v5H4zM8 2h1.500v4H8z',
  orbe: 'M12 2a8 8 0 110 16 8 8 0 010-16zM9 6a4 4 0 00-2.500 4H8a2.500 2.500 0 011.500-2.500zM5 19h14l2 4H3z',
  lezard: 'M12 1c2 0 3 2 3 4l4-2 1 1.500-4.500 3c.300 2 .300 4 0 6l4.500 3-1 1.500-4-2c-.500 3-1.500 5-3 8-1.500-3-2.500-5-3-8l-4 2-1-1.500 4.500-3c-.300-2-.300-4 0-6L4 4.500 5 3l4 2c0-2 1-4 3-4z',
  eclat: 'M12 1l2 6 5-4-2 6 6 1-5 3 4 5-6-1v6l-4-5-4 5v-6l-6 1 4-5-5-3 6-1-2-6 5 4z',
  cri: 'M2 3h20v13h-9l-6 6v-6H2zM11 6h2v5h-2zm0 6.500h2v2h-2z',
  dent: 'M5 2h14c1 3 0 7-2 9l-5 12L7 11C5 9 4 5 5 2z',
  coeur: 'M12 21C5 16 2 12 2 8a5 5 0 0110-1.500A5 5 0 0122 8c0 4-3 8-10 13z',
  pansement: 'M12 21C5 16 2 12 2 8a5 5 0 0110-1.500A5 5 0 0122 8c0 4-3 8-10 13zm-1-13v2.500H8.500v2H11V15h2v-2.500h2.500v-2H13V8z',
  coeurBrise: 'M12 21C5 16 2 12 2 8a5 5 0 019-2.500L9 9l4 2-3 4 3 5.300c-.300.200-.600.500-1 .700zM13.500 5A5 5 0 0122 8c0 4-3 8-7.500 11.800L12.500 15l3.500-4.500-4.500-2z',
  sel: 'M8 1h8l1 4H7zM7 6h10l1 15c0 1-1 2-2 2H8c-1 0-2-1-2-2zm3 4v2h1.500v-2zm3 0v2h1.500v-2z',
  tente: 'M12 2l11 19H1zm0 7l-4 12h8z',
  maison: 'M12 2l11 9h-3v11H4V11H1zm-2 12v8h4v-8z',
  lit: 'M2 6h2v7h9V9h6a3 3 0 013 3v8h-2v-3H4v3H2zm5 2a2 2 0 110 4 2 2 0 010-4z',
  fiole: 'M9 1h6v2h-1v5l6 10c1 2 0 5-3 5H7c-3 0-4-3-3-5l6-10V3H9zM7.500 16h9l1.500 2.500c.500 1-.200 2-1 2H7c-.800 0-1.500-1-1-2z',
  nez: 'M11 2h3v10l5 6c1 1.500 0 4-2 4h-2c-1 0-1.500-1-2.500-1S10 22 9 22c-2.500 0-4-2-3-4z',
  couteau: 'M20 1L8 14l3 3L22 4zM7 15l-5 5 2.500 2.500L10 18z',
  epees: 'M3 1l5 1 7 9-3 3-9-7zM21 1l-5 1-7 9 3 3 9-7zM4 16l2-2 4 4-2 2 2 2-2 1.500L2 18zM20 16l-2-2-4 4 2 2-2 2 2 1.500L22 18z',
  demon: 'M3 2c1 3 2 5 4.500 6A6.500 6.500 0 0112 6.500 6.500 6.500 0 0116.500 8C19 7 20 5 21 2c2 5 1 9-1.500 11 .300 1 .500 2 .500 3 0 4-3.500 7-8 7s-8-3-8-7c0-1 .200-2 .500-3C2 11 1 7 3 2zm4.500 11l1 3 3-1.500zm9 0l-4 1.500 3 1.500zM9 19h6l-3 2z',
  goutte: 'M12 1c4 6 7 10 7 14a7 7 0 01-14 0c0-4 3-8 7-14z',
  loup: 'M3 2l5 4h8l5-4v9l-3 7-6 5-6-5-3-7zm5 8l1 3 2.500-1zm8 0l-3.500 2 2.500 1zm-5.500 7h3L12 19z',
  patte: 'M12 11c3 0 6 4 6 7s-2 4-6 4-6-1-6-4 3-7 6-7zM5 8c1.100 0 2 1.100 2 2.500S6.100 13 5 13s-2-1.100-2-2.500S3.900 8 5 8zM9 3c1.100 0 2 1.100 2 2.500S10.100 8 9 8 7 6.900 7 5.500 7.900 3 9 3zM15 3c1.100 0 2 1.100 2 2.500S16.100 8 15 8s-2-1.100-2-2.500S13.900 3 15 3zM19 8c1.100 0 2 1.100 2 2.500s-.900 2.500-2 2.500-2-1.100-2-2.500.900-2.500 2-2.500z',
  piege: 'M2 14h20v3H2zM3 13l2-6 2 6zM8 13l2-7 2 7zM13 13l2-7 2 7zM18 13l2-6 1 6zM6 18h12v2H6z',
  acrobate: 'M15 1a2.500 2.500 0 110 5 2.500 2.500 0 010-5zM4 6l7 1 3 1 6-3 1 2-6 4-2 4 5 3-1 6-2.500-.500.500-4-5-2-3 5-4 2-1-2 3-2 3-7-1-3-5-1z',
  course: 'M14 1a2.500 2.500 0 110 5 2.500 2.500 0 010-5zM8 7h6l3 4 4 1-.500 2.500L16 13l-1.500-2-2 4 4 3-1 6H13l.500-4.500L9 17l-2 4-5 1-.500-2.500L5 19l3-7 1-2.500-2.500 1-1 3.500L3 13.500 4.500 8z',
  note: 'M9 3l12-2v14c0 1.700-1.600 3-3.500 3S14 16.700 14 15s1.600-3 3.500-3c.500 0 1 .100 1.500.300V6l-8 1.500V18c0 1.700-1.600 3-3.500 3S4 19.700 4 18s1.600-3 3.500-3c.500 0 1 .100 1.500.300z',
  signet: 'M6 1h12v22l-6-5-6 5z',
  chaine: 'M8 4h4a4 4 0 010 8H8a4 4 0 010-8zm0 2.500a1.500 1.500 0 000 3h4a1.500 1.500 0 000-3zM12 12h4a4 4 0 010 8h-4a4 4 0 010-8zm0 2.500a1.500 1.500 0 000 3h4a1.500 1.500 0 000-3z',
  batte: 'M17 1c3 0 5 3 4 6L10 19l-4-4L17 2zM5 16l3 3-4 4-3-3z',
  parchemin: 'M5 2h13a2 2 0 012 2v2h-3v14a2 2 0 01-2 2H4a2 2 0 01-2-2v-2h3zm3 5v1.500h6V7zm0 4v1.500h6V11zm0 4v1.500h4V15z',
  croix: 'M10 1h4v6h6v4h-6v12h-4V11H4V7h6z',
  corde: 'M2 11c4-1 6-5 10-5s6 4 10 5v2c-4 1-6 5-10 5S6 14 2 13zm10-3c-2 0-3 2-3 4s1 4 3 4 3-2 3-4-1-4-3-4z',
  chapelet: 'M12 1a7 7 0 016.900 8.200l-2-.300A5 5 0 107.100 8.900l-2 .300A7 7 0 0112 1zM11 9h2v4h3v2h-3v8h-2v-8H8v-2h3z',
  oreille: 'M12 1c5 0 8 3 8 8 0 4-3 5-4 8-1 4-3 6-6 6-3 0-5-2-5-5h3c0 1 1 2 2 2s2-1 3-4 4-4 4-7c0-3-2-5-5-5S7 6 7 9H4c0-5 3-8 8-8z',
  lune: 'M15 2A10.500 10.500 0 1022 15 8.500 8.500 0 0115 2z',
  muet: 'M12 2a10 10 0 110 20 10 10 0 010-20zM8.500 8a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm7 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3z',
  peur: 'M12 2a10 10 0 110 20 10 10 0 010-20zM8.500 7a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm7 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3zM12 12.500a3 3.500 0 100 7 3 3.500 0 000-7z',
  crane: 'M12 1c5 0 9 4 9 9 0 3-1 5-3 6.500V20h-2v3h-2v-3h-4v3H8v-3H6v-3.500C4 15 3 13 3 10c0-5 4-9 9-9zM8 9c-1.100 0-2 1.100-2 2.500S6.900 14 8 14s2-1.100 2-2.500S9.100 9 8 9zm8 0c-1.100 0-2 1.100-2 2.500s.900 2.500 2 2.500 2-1.100 2-2.500S17.100 9 16 9zm-4 5l-1.500 3h3z',
  retour: 'M10 4v4h5a6 6 0 010 12H6v-3h9a3 3 0 000-6h-5v4L3 9.500z',
  echelle: 'M6 1h2.500v22H6zM15.500 1H18v22h-2.500zM8 4h8v2H8zM8 9h8v2H8zM8 14h8v2H8zM8 19h8v2H8z',
  haut: 'M12 2l9 10h-6v10H9V12H3z',
  bas: 'M12 22L3 12h6V2h6v10h6z',
  droite: 'M2 9h11V4l9 8-9 8v-5H2z',
  vertige: 'M12 3a9 9 0 019 9h-2.500A6.500 6.500 0 0012 5.500 4.500 4.500 0 007.500 10a3 3 0 003 3v2.500A5.500 5.500 0 015 10a7 7 0 017-7zM16 14l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1zM6 17l.700 1.800 1.800.700-1.800.700L6 22l-.700-1.800-1.800-.700 1.800-.700z',
  porte: 'M5 1h14v22H5zm9.500 10a1.500 1.500 0 100 3 1.500 1.500 0 000-3z',
  balance: 'M11 2h2v2l7 1v2h-1l3 7a4 4 0 01-8 0l3-7-5-.700V20h4v2H8v-2h3V6.300L6 7l3 7a4 4 0 01-8 0l3-7H3V5l8-1zM5 9l-1.800 4.500h3.600zm14 0l-1.800 4.500h3.600z',
  interdit: 'M12 1a11 11 0 110 22 11 11 0 010-22zm0 3a8 8 0 00-6.300 12.900L16.900 5.700A8 8 0 0012 4zm6.300 3.100L7.100 18.300A8 8 0 0018.300 7.100z',
  de: 'M3 3h18v18H3zm4.500 3a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm9 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm-4.500 4.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm-4.500 4.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm9 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3z',
  caisse: 'M2 5h20v4H2zM3 10h18v10H3zm6 2v2h6v-2z',
  sac: 'M9 1h6v3h2a3 3 0 013 3v13a3 3 0 01-3 3H7a3 3 0 01-3-3V7a3 3 0 013-3h2zm1.500 1.500V4h3V2.500zM7 13v6h10v-6z',
  buche: 'M5 6h13c2.200 0 4 2.700 4 6s-1.800 6-4 6H5c-2.200 0-4-2.700-4-6s1.800-6 4-6zm13 2.500c-.800 0-1.500 1.600-1.500 3.500s.700 3.500 1.500 3.500 1.500-1.600 1.500-3.500-.700-3.500-1.500-3.500z',
  son: 'M2 8h5l6-5v18l-6-5H2zM16 8c2 2 2 6 0 8l-1.200-1.200c1.200-1.500 1.200-4 0-5.600zM19 5c3.500 3.500 3.500 10.500 0 14l-1.200-1.200c2.800-3 2.800-8.600 0-11.600z',
  sonCoupe: 'M2 8h5l6-5v18l-6-5H2zM15 9.500l1.500-1.500 2.500 2.500L21.500 8 23 9.500 20.500 12l2.500 2.500-1.500 1.500-2.500-2.500-2.500 2.500-1.500-1.500 2.500-2.500z',
  coche: 'M9 20L2 13l3-3 4 4L19 3l3 3z',
  cadenas: 'M12 1a6 6 0 016 6v3h2v13H4V10h2V7a6 6 0 016-6zm0 3a3 3 0 00-3 3v3h6V7a3 3 0 00-3-3zm0 10a2 2 0 00-1 3.700V20h2v-2.300A2 2 0 0012 14z',
  boussole: 'M12 1a11 11 0 110 22 11 11 0 010-22zm0 2.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM16.500 7.500L14 14l-6.500 2.500L10 10z',
  sablier: 'M5 1h14v3l-5 8 5 8v3H5v-3l5-8-5-8zm3 3l4 6 4-6zm4 10l-4 6h8z',
  engrenage: 'M10 1h4l.700 3 2 .900 2.600-1.600 2.800 2.800-1.600 2.600.900 2 3 .700v4l-3 .700-.900 2 1.600 2.600-2.800 2.800-2.600-1.600-2 .900-.700 3h-4l-.700-3-2-.900-2.600 1.600-2.800-2.800 1.600-2.600-.900-2-3-.700v-4l3-.700.900-2-1.600-2.600 2.800-2.800 2.600 1.600 2-.900zm2 7a4 4 0 100 8 4 4 0 000-8z',
  groupe: 'M8 4a3 3 0 110 6 3 3 0 010-6zM16 4a3 3 0 110 6 3 3 0 010-6zM2 20c0-5 2-8 6-8s6 3 6 8zM14.500 12.300c.500-.200 1-.300 1.500-.300 4 0 6 3 6 8h-6c0-3-.500-5.500-1.500-7.700z',
  diplome: 'M12 3l11 5-11 5L1 8zM5 11.500l7 3.200 7-3.200V16c0 2-3 4-7 4s-7-2-7-4zM21 9h1.500v7H21z',
  route: 'M9 1h6l5 22H4zm2 3v4h2V4zm0 7v4h2v-4zm0 7v3h2v-3z',
  exclamation: 'M10 2h4l-1 13h-2zM12 17.500a2.500 2.500 0 110 5 2.500 2.500 0 010-5z',
  plus: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
  moins: 'M3 10h18v4H3z',
  soleil: 'M12 6a6 6 0 110 12 6 6 0 010-12zM11 0h2v4h-2zM11 20h2v4h-2zM0 11h4v2H0zM20 11h4v2h-4zM3 4.500L4.500 3l2.800 2.800-1.500 1.500zM16.700 18.200l1.500-1.500L21 19.500 19.500 21zM3 19.500l2.800-2.800 1.500 1.500L4.500 21zM16.700 5.800L19.500 3 21 4.500l-2.800 2.800z',
  flocon: 'M11 1h2v22h-2zM2.500 6.200l1-1.700 19 11-1 1.700zM2.500 17.800l19-11 1 1.700-19 11z',
  terre: 'M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z',
};

/** Le glyphe qui remplace chaque emoji des données et de l'interface. */
const TABLE = {
  etoile: '✨ 🌟 ✴ ✦ ⭐',
  eclair: '⚡',
  bougie: '🕯',
  priere: '🙏 😇',
  mains: '🙌 🤲 ✋',
  bouclier: '🛡',
  mur: '🧱',
  fleches: '↔',
  cycle: '🔄 ♻ 🔀',
  drapeau: '🚩 🏳 🏁',
  marteau: '🔨 🛠',
  medaille: '🎖 🎗',
  trophee: '🏆',
  cible: '🎯',
  crochet: '🪝',
  cor: '📯 📣',
  sommeil: '💤 😴',
  lit: '🛏',
  pluie: '🌧',
  bombe: '💣',
  pied: '🦶 👣 🥾',
  pioche: '⛏',
  tonneau: '🛢',
  trou: '🕳',
  bourse: '💰',
  piece: '🪙',
  feuille: '🍃 🌿 🌱 🌾 🍂',
  vent: '💨 🌬 🌪 🌀',
  epingle: '📌 📍',
  arc: '🏹',
  oeil: '👁',
  loupe: '🔍 🔎',
  rocher: '🪨',
  masque: '🎎 🎭 🃏',
  flamme: '🌶 🔥',
  marmite: '🍲',
  pain: '🍞',
  rat: '🐭 🐀 🦦',
  brume: '🌫 ☁',
  bulles: '🫧',
  escargot: '🐌',
  orbe: '🔮',
  lezard: '🦎 🐊',
  eclat: '💥',
  cri: '🗯 😡',
  peur: '😨',
  dent: '🦷',
  coeur: '❤',
  pansement: '🩹',
  coeurBrise: '💔',
  sel: '🧂',
  tente: '⛺ 🏕',
  maison: '🏠 🏘',
  fiole: '🧪 ⚗ 🫗 🍾',
  nez: '👃',
  couteau: '🔪 🗡',
  epees: '⚔',
  demon: '😈 👹',
  goutte: '🩸',
  loup: '🐺 🐕',
  patte: '🐾 🐆',
  piege: '🪤',
  acrobate: '🤸 🤺',
  course: '🏃',
  note: '🎵 🎶',
  signet: '🔖',
  chaine: '⛓ 🔗',
  batte: '🏏',
  parchemin: '📜',
  croix: '✝',
  corde: '🪢',
  chapelet: '📿',
  oreille: '👂',
  lune: '🌒 🌙 🌕',
  muet: '😶',
  crane: '💀 ☠',
  retour: '↩',
  echelle: '🧗',
  haut: '⬆',
  bas: '⬇ ⤵',
  droite: '👉',
  vertige: '💫 😵',
  porte: '🚪',
  balance: '⚖',
  interdit: '⛔',
  de: '🎲',
  caisse: '📦 🛒',
  sac: '🎒',
  buche: '🪵',
  son: '🔊',
  sonCoupe: '🔇',
  coche: '✓ ✔',
  cadenas: '🔒',
  boussole: '🧭',
  sablier: '⏳ ⌛',
  engrenage: '⚙',
  groupe: '👥 🤝',
  diplome: '🎓',
  route: '🛤',
  exclamation: '❗',
  plus: '➕',
  moins: '➖',
  soleil: '☀',
  flocon: '❄ 🧊',
  terre: '🟫',
};

/** Emoji (sans sélecteur de variante) → nom du glyphe. */
export const SIGNES = new Map(Object.entries(TABLE).flatMap(([nom, signes]) => signes.split(' ').map((s) => [s, nom])));

// Un emoji, avec son éventuel sélecteur de variante ; les signes simples dessinés (✦ ✓ ↔ ↩) en font partie.
const MOTIF = /(?:\p{Extended_Pictographic}|[✦✓↔↩⬆⬇])️?/gu;
const nu = (signe) => signe.replace(/️/g, '');

/** Le nom du glyphe d'un emoji, ou null s'il n'en a pas. */
export const glypheDe = (signe) => SIGNES.get(nu(signe)) ?? null;

/** Les emojis d'un texte, dans l'ordre. */
export const signesDe = (texte) => String(texte).match(MOTIF) ?? [];

/** La balise svg d'un glyphe. */
export function svgIcone(nom, classe = 'icone') {
  return `<svg class="${classe}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="${GLYPHES[nom]}"/></svg>`;
}

/** Remplace, dans un texte HTML déjà sûr, chaque emoji connu par son icône. */
export function iconiserTexte(html) {
  return String(html).replace(MOTIF, (signe) => {
    const nom = glypheDe(signe);
    return nom ? svgIcone(nom) : signe;
  });
}

const HORS_CHAMP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'svg', 'path', 'TITLE']);

/** Remplace les emojis des textes d'un morceau de page par leurs icônes. */
export function iconiser(racine) {
  if (racine.nodeType === 3) return iconiserNoeud(racine);
  if (racine.nodeType !== 1 || HORS_CHAMP.has(racine.nodeName)) return;
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      for (let p = n.parentNode; p && p !== racine.parentNode; p = p.parentNode) if (HORS_CHAMP.has(p.nodeName)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const textes = [];
  while (marcheur.nextNode()) textes.push(marcheur.currentNode);
  textes.forEach(iconiserNoeud);
}

function iconiserNoeud(noeud) {
  const texte = noeud.nodeValue;
  if (!texte || !noeud.parentNode) return;
  if (texte.search(MOTIF) < 0) return;
  // Une liste déroulante ne peut pas contenir de dessin : l'emoji y est simplement retiré.
  if (noeud.parentNode.nodeName === 'OPTION') {
    noeud.nodeValue = texte.replace(MOTIF, (s) => (glypheDe(s) ? '' : s)).trim();
    return;
  }
  const morceaux = document.createDocumentFragment();
  let dernier = 0;
  let change = false;
  for (const m of texte.matchAll(MOTIF)) {
    const nom = glypheDe(m[0]);
    if (!nom) continue;
    change = true;
    if (m.index > dernier) morceaux.append(texte.slice(dernier, m.index));
    const gabarit = document.createElement('template');
    gabarit.innerHTML = svgIcone(nom);
    morceaux.append(gabarit.content);
    dernier = m.index + m[0].length;
  }
  if (!change) return;
  if (dernier < texte.length) morceaux.append(texte.slice(dernier));
  noeud.parentNode.replaceChild(morceaux, noeud);
}

/** Surveille la page : tout texte ajouté voit ses emojis remplacés par des icônes. */
export function observerIcones(racine = document.body) {
  iconiser(racine);
  const veilleur = new MutationObserver((changements) => {
    for (const c of changements) {
      if (c.type === 'characterData') iconiser(c.target);
      else for (const n of c.addedNodes) iconiser(n);
    }
  });
  veilleur.observe(racine, { childList: true, subtree: true, characterData: true });
  return veilleur;
}

const traces = new Map();

/** Dessine l'icône d'un emoji sur un canvas, centrée en (x, y). Rend faux si l'emoji n'a pas d'icône. */
export function tracerIcone(ctx, signe, x, y, taille, couleur, cerne = null) {
  const nom = glypheDe(signe);
  if (!nom) return false;
  let trace = traces.get(nom);
  if (!trace) {
    trace = new Path2D(GLYPHES[nom]);
    traces.set(nom, trace);
  }
  ctx.save();
  ctx.translate(x - taille / 2, y - taille / 2);
  ctx.scale(taille / 24, taille / 24);
  if (cerne) {
    ctx.strokeStyle = cerne;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke(trace);
  }
  ctx.fillStyle = couleur;
  ctx.fill(trace, 'evenodd');
  ctx.restore();
  return true;
}

/** Sépare l'emoji placé en tête d'un texte : { signe, reste }. */
export function enTete(texte) {
  const m = /^((?:\p{Extended_Pictographic}|[✦✓↔↩⬆⬇])️?)\s*/u.exec(String(texte));
  return m && glypheDe(m[1]) ? { signe: m[1], reste: String(texte).slice(m[0].length) } : { signe: null, reste: String(texte) };
}

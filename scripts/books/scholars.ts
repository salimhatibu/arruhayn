// One name per scholar, whatever spelling a book uses ("Ibn 'Uthaimeen", "Shaikh Ibn Uthaymeen"...).
// Names already on the site (Imam Ibn Baz) are kept as they are.

const SCHOLARS: [string, RegExp][] = [
  ['Shaykh ʿAbd al-ʿAziz ar-Rayyis', /ra[iy]yis\b/i],
  ['Imam Ibn Baz', /\bbaa?z\b|bin baz|ibn baaz|abdul-?\s?azeez (ibn|bin) (abdullaah|abdullah)/i],
  ['Shaykh Ibn ʿUthaymin', /uthai?mee?n|uthaimin|uthaymee?n|uthaymin|^uthaimeen$|ʿuthaymin|othaimeen|al-?uthaimeen|saalih al-uthai|salih al-uthay/i],
  ['Shaykh al-Albani', /alb[aā]a?nee|albani/i],
  ['Shaykh Salih al-Fawzan', /fawzaa?n|fauzaan|fozan|fowzaa?n/i],
  ['Shaykh Ibn Jibrin', /jibree?n|jibrin|jibreen|jabreen/i],
  ['The Council of Senior Scholars', /(council|committee|board) of (the )?(senior|eminent) scholars|hay.?at kibaa?r al-?.?ulamaa?/i],
  ['The Permanent Committee', /permanent committee|lajnah|al-?lajnah ad-?daa?imah|standing committee/i],
  ['Shaykh Muqbil al-Wadiʿi', /mu[qg]p?bil|waadi.?ee|wadi'?i/i],
  ['Shaykh Muhammad ibn Hadi al-Madkhali', /muhammad (ibn|bin) haa?dee?|haadee al-?madkhal|hadi al-?madkhal/i],
  ['Shaykh Zayd al-Madkhali', /zaid al-?madkhal|zayd al-?madkhal/i],
  ['Shaykh Rabiʿ al-Madkhali', /rabee'?\s|rabi'?\s|madkhalee|madkhali/i],
  ['Shaykh Wasiullah Abbas', /wasee.{0,3}u?llaah|wasiullah|wasi'?ullah/i],
  ['Shaykh Ibn Taymiyyah', /taimiy+ah|taymiy+ah/i],
  ['Shaykh Muhammad ibn Ibrahim Al ash-Shaykh', /muhammad (ibn|bin) ibraa?h(ee|i)m|^ibn ibraa?h(ee|i)m$/i],
  ['Shaykh ʿAbd al-ʿAziz Al ash-Shaykh', /(abdul-?\s?'?azee?z|abd al-?'?aziz) (ibn 'abdullaah )?(aal|al) ash-?sha[iy]kh|mufti.*aal ash-?sh/i],
  ['Shaykh ʿAbdullah ibn Humayd', /(ibn|bin) humai?y?d/i],
  ['Shaykh Saʿd al-Humayd', /al-?humai?y?d/i],
  ['Shaykh ʿAbd ar-Rahman as-Saʿdi', /as-?sa'?dee?\b|as-?sa'?di\b|sa'dee/i],
  ['Shaykh Salih al-Luhaydan', /luhai?daa?n/i],
  ['Shaykh Muhammad Aman al-Jami', /jaamee|al-?jami\b/i],
  ['Shaykh Ahmad an-Najmi', /najmee|najmi/i],
  ['Shaykh ʿUbayd al-Jabiri', /jaa?biree|jabiri/i],
  ['Shaykh Salih as-Suhaymi', /suhaimee|suhaymee|suhaymi/i],
  ['Shaykh ʿAbd al-Muhsin al-ʿAbbad', /abbaad|al-?'?abbad/i],
  ['Shaykh Ahmad Bazmul', /ba+zmool|bazmul/i],
  ['Shaykh Ibrahim ar-Ruhayli', /ibraa?hee?m ar-?ruhayl/i],
  ['Shaykh Sulayman ar-Ruhayli', /sulaa?ymaa?n ar-?ruhayl/i],
  ['Shaykh ʿAli at-Tuwayjiri', /tuwayjaree|tuwai?jri/i],
  ['Shaykh Khalid ar-Radadi', /radd?aa?dee|radadi/i],
  ['Shaykh ʿAbd ar-Rahman Muhyiddin', /muhyi?u?dd?i?e?e?n/i],
  ['Shaykh ʿAli Nasir al-Faqihi', /fa[qg]i?hee|faqihi/i],
  ['Shaykh Salih as-Sindi', /sindee|as-?sindi/i],
  ['Shaykh ʿAbdullah al-Bukhari', /abdullaah al-?bukhaa?ree|abdullah al-?bukhari/i],
  ['Shaykh Mashhur Hasan Al Salman', /mashhoor|mashhur/i],
  ['Shaykh ʿAli Hasan al-Halabi', /halabee|halabi/i],
  ['Shaykh Salim al-Hilali', /hilaalee|hilali/i],
]

export function canonicalScholar(raw: string | null): string | null {
  if (!raw) return null
  const name = raw.replace(/[[\]()_|:]/g, ' ').replace(/[‘’ʿ`“”]/g, "'").replace(/\s+/g, ' ').trim()
  if (!name) return null
  for (const [canon, re] of SCHOLARS) if (re.test(name)) return canon
  // Unknown names are kept, tidied, so they can be added above once seen in the report.
  return name.replace(/^(the )?(shaikh|sheikh|shaykh)\s+/i, 'Shaykh ')
}

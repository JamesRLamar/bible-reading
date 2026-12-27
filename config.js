/**
 * Bible Reading Plan Configuration
 * 
 * Adjust these settings each year to align themed weeks with their holidays.
 */

module.exports = {
  // When does your reading plan year start?
  startDate: '2027-01-03', // First Sunday of 2027
  
  // Anchor specific weeks to calendar dates
  // The week containing this date will use the specified reading.
  // Prep-week rule: use the Sunday before the Saturday immediately preceding the holy day.
  // Format: 'YYYY-MM-DD': 'filename-without-extension'
  anchors: {
    // Passover prep week for teaching on the prior Saturday (holy day: April 21-22 at sunset)
    '2027-04-11': '8-passover-and-the-spring-feasts',

    // Preparation week right before Pentecost 2027 (June 13)
    '2027-06-06': '20-preparation-for-pentecost',
    
    // Trumpets prep week for teaching on the prior Saturday (holy day: Oct 1-2 at sunset)
    '2027-09-19': '35-preparation-for-trumpets',

    // Fall Feasts - week leading up to Feast of Trumpets 2027 (Oct 1-2 at sunset)
    '2027-09-26': '39-trumpets-and-the-fall-feasts',

    // Days of Awe between Trumpets and Yom Kippur
    '2027-10-03': '34-the-days-of-awe-repentance-before-the-king',

    // Yom Kippur 2027 (Oct 10-11 at sunset)
    '2027-10-10': '36-yom-kippur-atonement-and-access-to-god',

    // Feast of Tabernacles 2027 (Oct 15-22 at sunset)
    '2027-10-17': '37-feast-of-tabernacles-god-dwells-with-us',

    // Ingathering / Shemini Atzeret 2027 (Oct 22-23)
    '2027-10-24': '38-the-ingathering-joy-at-the-end-of-the-harvest',

    // Hanukkah 2027 (Dec 24-Jan 1 at sunset) — week containing Dec 24
    '2027-12-19': '48-shine-where-you-are',
  },
  
  // Optional: manually set the full week order (overrides anchors if provided)
  // Uncomment and customize if you want complete control
  // weekOrder: [
  //   '1-creation-fall-and-redemption',
  //   '2-covenants-of-god-with-humanity',
  //   // ... all 52 weeks in your desired order
  // ],
};

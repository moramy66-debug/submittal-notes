/* Ramz Letters: template list.
 *
 * Drop ready-made letter templates into the array below. Nothing else needs to change.
 * Each template:
 *   {
 *     id:   'unique-id',              // letters, digits, dashes
 *     name: 'Short name shown in the picker',
 *     fields: {                       // every key is optional; missing keys are left untouched
 *       title:    'Letter title (centered, bold)',
 *       subject:  'Text after "الموضوع :"',
 *       intro:    'Optional paragraph before the numbered findings',
 *       findings: ['finding 1', 'finding 2'],              // numbered 1. 2. 3.
 *       recIntro: 'Paragraph under "التوصيات :"',
 *       recs:     [{ head: 'Bold heading', text: 'Body' }], // numbered 1- 2- 3-
 *       closingReq: 'Bold closing request paragraph'
 *     }
 *   }
 * Inside any text, wrap words in **double asterisks** to make them bold.
 * Header fields (date, project, location, developer, consultant, contractor) and the signature block
 * are never set by a template. Put unfilled spots in [square brackets]: the app warns about them.
 */
window.RAMZ_LETTER_TEMPLATES = (window.RAMZ_LETTER_TEMPLATES || []).concat([
  {
    id: 'example-structure',
    name: '[EXAMPLE] Structure only, no wording',
    fields: {
      title: '[عنوان الخطاب]',
      subject: '[موضوع الخطاب]',
      findings: ['[نص الملاحظة الأولى]', '[نص الملاحظة الثانية]'],
      recIntro: '[تمهيد التوصيات]',
      recs: [{ head: '[عنوان التوصية الأولى]', text: '[نص التوصية الأولى]' }, { head: '[عنوان التوصية الثانية]', text: '[نص التوصية الثانية]' }],
      closingReq: '[الطلب الختامي]'
    }
  }
]);

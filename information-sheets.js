const informationSheetTitles = {
  customer: 'Customer Information Sheet',
  job: 'Job Information Sheet'
};

const informationSheetCommonFields = [
  ['date', 'Date', 'date'],
  ['lossType', 'Loss type', ['', 'Storm', 'Fire', 'Water']],
  ['jobName', 'Job name'],
  ['address', 'Job address'],
  ['city', 'City'],
  ['state', 'State'],
  ['zip', 'ZIP code'],
  ['phone', 'Phone', 'tel'],
  ['email', 'Email', 'email'],
  ['insurer', 'Insurance company'],
  ['claim', 'Claim number']
];

const informationSheetBoxes = [
  ['small', 'Small boxes', 'count'],
  ['medium', 'Medium boxes', 'count'],
  ['large', 'Large boxes', 'count'],
  ['wardrobe', 'Wardrobe boxes', 'count'],
  ['tv', 'TV boxes', 'count']
];

const informationSheetSections = {
  customer: [
    ['Customer and claim', [...informationSheetCommonFields,
      ['lossDate', 'Date of loss', 'date'],
      ['adjuster', 'Adjuster name'],
      ['adjusterPhone', 'Adjuster phone', 'tel'],
      ['adjusterEmail', 'Adjuster email', 'email'],
      ['referredBy', 'Referred by']
    ]],
    ['Estimated boxes', informationSheetBoxes],
    ['Containers and authorization', [
      ['containerCount', 'Containers required', 'count'],
      ['onSite', 'Containers on site', ['', 'Yes', 'No']],
      ['placement', 'Container placement'],
      ['authorized', 'Work authorization signed', ['', 'Yes', 'No']]
    ]],
    ['Notes', [['notes', 'Job notes and issues', 'textarea']]]
  ],
  job: [
    ['Job and claim', informationSheetCommonFields],
    ['Materials used', informationSheetBoxes],
    ['Hours and equipment', [
      ['packOutHours', 'Total pack-out hours', 'hours'],
      ['putBackHours', 'Total put-back hours', 'hours'],
      ['containers', 'Container numbers'],
      ['ipads', 'iPads used']
    ]],
    ['Notes', [['notes', 'Job notes and special information', 'textarea']]]
  ]
};

let activeInformationSheet = null;

function informationSheetField([name, label, type = 'text'], value = '') {
  const id = 'information-' + name;
  let control;
  if (Array.isArray(type)) {
    control = '<select id="' + id + '" name="' + name + '">' +
      type.map(option => '<option value="' + esc(option) + '"' +
        (option === value ? ' selected' : '') + '>' + esc(option || 'Select…') + '</option>').join('') +
      '</select>';
  } else if (type === 'textarea') {
    control = '<textarea id="' + id + '" name="' + name +
      '" rows="5" maxlength="4000">' + esc(value) + '</textarea>';
  } else {
    const numeric = type === 'count' || type === 'hours';
    const constraints = numeric
      ? ' min="0" max="999999" step="' + (type === 'count' ? '1' : '0.01') + '"'
      : ' maxlength="300"';
    control = '<input id="' + id + '" name="' + name + '" type="' +
      (numeric ? 'number' : type) + '"' + constraints + ' value="' + esc(value) + '">';
  }
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + control + '</div>';
}

function informationSheetDefaults(group) {
  const request = group.requests[0];
  const signature = request?.document_data || {};
  const draft = group.drafts[0];
  const authorizationSigned = group.pdfs.some(document =>
    /work authorization/i.test(document.form_name || '')) || group.requests.some(row =>
    row.form_type === 'auth' && ['signed', 'completed', 'complete'].includes(row.status));

  return {
    date: new Date().toLocaleDateString('sv-SE'),
    jobName: group.data.customer,
    address: group.data.address,
    city: draft?.customers?.city || signature.city,
    email: request?.customer_email,
    insurer: draft?.insurance_company || signature.insurer,
    claim: group.data.claim,
    lossDate: draft?.date_of_loss || signature.loss,
    authorized: authorizationSigned ? 'Yes' : ''
  };
}

function updateEstimatedBoxTotal() {
  const form = $('informationSheetForm');
  const total = $('informationBoxTotal');
  if (total) total.textContent = informationSheetBoxes.reduce((sum, [name]) =>
    sum + (form.elements[name].valueAsNumber || 0), 0);
}

async function openInformationSheet(group, type) {
  if (!group || !sb || !employeeRole) return;

  const sheet = { key: group.key, type, revision: null };
  activeInformationSheet = sheet;
  const form = $('informationSheetForm');
  const status = $('informationSheetStatus');
  $('informationSheetTitle').textContent = informationSheetTitles[type];
  $('informationSheetJob').textContent = [group.data.customer, group.data.address].filter(Boolean).join(' · ');
  $('informationSheetFields').replaceChildren();
  form.hidden = true;
  status.textContent = 'Loading…';
  show('informationSheet');

  try {
    const { data, error } = await sb.from('job_information_sheets')
      .select('form_data,revision').eq('job_key', sheet.key).eq('sheet_type', type).maybeSingle();
    if (activeInformationSheet !== sheet) return;
    if (error) throw error;

    const values = data?.form_data || informationSheetDefaults(group);
    sheet.revision = data?.revision ?? null;
    $('informationSheetFields').innerHTML = informationSheetSections[type].map(([title, fields]) =>
      '<fieldset><legend>' + title + '</legend><div class="information-grid">' +
      fields.map(field => informationSheetField(field, values[field[0]])).join('') +
      '</div>' + (title === 'Estimated boxes'
        ? '<p>Total boxes <output id="informationBoxTotal"></output></p>' : '') +
      '</fieldset>').join('');
    updateEstimatedBoxTotal();
    form.hidden = false;
    status.textContent = '';
  } catch (error) {
    if (activeInformationSheet === sheet) status.textContent =
      'Unable to load this sheet. ' + error.message;
  }
}

async function saveInformationSheet(event) {
  event.preventDefault();
  const sheet = activeInformationSheet;
  const form = $('informationSheetForm');
  const button = $('informationSheetSave');
  const status = $('informationSheetStatus');
  if (!sheet || button.disabled || !sb || !employeeRole) return;

  const formData = Object.fromEntries(new FormData(form));
  const revision = (sheet.revision ?? 0) + 1;
  button.disabled = true;
  status.textContent = 'Saving…';

  try {
    const table = sb.from('job_information_sheets');
    const values = { form_data: formData, revision };
    const write = sheet.revision === null
      ? table.insert({ ...values, job_key: sheet.key, sheet_type: sheet.type })
      : table.update(values).eq('job_key', sheet.key).eq('sheet_type', sheet.type)
        .eq('revision', sheet.revision);
    const { data, error } = await write.select('revision').maybeSingle();
    if (error?.code === '23505' || (!error && !data)) {
      throw new Error('Someone else saved this sheet. Keep a copy of your edits, then reopen the sheet.');
    }
    if (error) throw error;
    sheet.revision = data.revision;
    if (activeInformationSheet === sheet) status.textContent = 'Saved.';
  } catch (error) {
    if (activeInformationSheet === sheet) status.textContent = 'Save failed. ' + error.message;
  } finally {
    button.disabled = false;
  }
}

document.getElementById('informationSheetForm').addEventListener('submit', saveInformationSheet);
document.getElementById('informationSheetForm').addEventListener('input', updateEstimatedBoxTotal);

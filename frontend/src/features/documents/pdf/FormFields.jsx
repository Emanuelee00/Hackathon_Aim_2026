// Les champs d'un PDF qui est un formulaire (CERFA, dossier de subvention…) : on les remplit ici, ils sont écrits dans le PDF
// téléchargé puis figés.
function Field({ field, value, onChange }) {
  if (field.type === 'check') return <label className="site-check"><input type="checkbox" checked={Boolean(value)} onChange={event => onChange(event.target.checked)} /> {field.name}</label>;
  if (field.type === 'choice') return <label className="field"><span>{field.name}</span><select value={value} onChange={event => onChange(event.target.value)}><option value="">—</option>{field.options.map(option => <option key={option}>{option}</option>)}</select></label>;
  return <label className="field"><span>{field.name}</span><input value={value} onChange={event => onChange(event.target.value)} /></label>;
}

export default function FormFields({ sources, values, onChange }) {
  const forms = sources.filter(source => source.fields.length);
  if (!forms.length) return null;
  return <details className="panel pdf-form" open>
    <summary>Champs du formulaire</summary>
    {forms.map(source => <fieldset key={source.id} className="site-list"><legend>{source.name}</legend>
      {source.fields.map(field => <Field key={field.name} field={field} value={values[source.id]?.[field.name] ?? field.value} onChange={value => onChange(source.id, field.name, value)} />)}
    </fieldset>)}
  </details>;
}

import { edit } from '../../textStyle.js';
import { ContactForm } from '../../../site-pages/Contact.jsx';

export default function ContactSection({ contact }) {
  const e = key => edit('contact', contact.styles, key);
  return <section id="contact" className="block" aria-labelledby="contact-titre">
    <p className="kicker" {...e('kicker')}>{contact.kicker}</p>
    <h2 id="contact-titre" {...e('title')}>{contact.title}</h2>
    {contact.text && <p {...e('text')}>{contact.text}</p>}
    <ContactForm />
  </section>;
}

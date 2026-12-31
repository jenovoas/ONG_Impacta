const PUBLIC_FAQS = [
  {
    question: '¿Qué es Impacta+?',
    answer: 'Impacta+ reúne herramientas para que organizaciones sociales y ambientales organicen su trabajo de conservación en terreno.',
  },
  {
    question: '¿Cómo puede participar una persona?',
    answer: 'Puede apoyar una campaña, invitar a más personas o conocer el trabajo que comparten las organizaciones.',
  },
  {
    question: '¿Qué herramientas ofrece Impacta+ para una ONG?',
    answer: 'Ofrece herramientas para organizar personas y equipos, consultar fichas de flora y fauna y organizar actividades y tareas de terreno.',
  },
  {
    question: '¿Qué información incluye la Biblioteca de Especies?',
    answer: 'Incluye fichas de flora y fauna con descripciones e imágenes; no incluyen clasificación UICN validada.',
  },
  {
    question: '¿Cómo se limita el acceso a cada organización?',
    answer: 'El acceso se limita a la organización asociada a la sesión y al rol de cada persona usuaria.',
  },
] as const;

export function PublicFaq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="relative isolate border-y border-[#9bdfff]/15 bg-[radial-gradient(ellipse_at_8%_0%,rgba(0,168,255,.09),transparent_52%)] py-20 md:py-28"
    >
      <div aria-hidden="true" className="absolute inset-0 z-0 bg-[#06131d]/90" />
      <div className="relative z-10 mx-auto max-w-5xl px-6">
        <h2 id="faq-heading" className="mb-10 max-w-2xl font-headline text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Preguntas frecuentes
        </h2>
        <div className="divide-y divide-[#9bdfff]/15 border-y border-[#9bdfff]/15">
          {PUBLIC_FAQS.map(({ question, answer }) => (
            <article key={question} className="py-6 sm:py-7">
              <h3 className="max-w-3xl font-headline text-lg font-bold leading-snug text-white sm:text-xl">
                {question}
              </h3>
              <p className="mt-3 max-w-3xl text-base leading-7 text-[#d3dbe3]">
                {answer}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

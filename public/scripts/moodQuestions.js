(function () {
  const form = document.getElementById('moodForm');
  if (!form) return;

  const steps = Array.from(form.querySelectorAll('.mq-step'));
  const stepLabel = document.getElementById('mqStepLabel');

  let idx = 0; // 0-based step index

  function show(i) {
    steps.forEach((fs, j) => {
      fs.hidden = j !== i;
    });
    if (stepLabel) stepLabel.textContent = `Step ${i + 1} of ${steps.length}`;
  }

  function currentRequiredAnswered() {
    const radios = steps[idx].querySelectorAll('input[type="radio"][name]');
    const name = radios[0] && radios[0].name;
    if (!name) return false;
    return !!form.querySelector(`input[name="${name}"]:checked`);
  }

  form.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.classList.contains('next')) {
      if (!currentRequiredAnswered()) {
        // native constraint UI
        const first = steps[idx].querySelector('input[type="radio"]');
        if (first) first.reportValidity && first.reportValidity();
        return;
      }
      if (idx < steps.length - 1) {
        idx++;
        show(idx);
      }
    }

    if (target.classList.contains('back')) {
      if (idx > 0) {
        idx--;
        show(idx);
      }
    }
  });

  // On first load:
  show(idx);

  // Prevent submit if final question unanswered
  form.addEventListener('submit', (e) => {
    if (!currentRequiredAnswered()) {
      e.preventDefault();
      const first = steps[idx].querySelector('input[type="radio"]');
      if (first) first.reportValidity && first.reportValidity();
    }
  });
})();

for (const button of document.querySelectorAll('button')) {
  button.addEventListener('click', async () => {
    const card = button.closest('section');
    try {
      await navigator.clipboard.writeText(
        card.querySelector('p').textContent + '\n' + card.querySelector('a').href,
      );
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select the message and link above to copy';
    }
  });
}

const buttons = document.querySelectorAll('button');
for (const button of buttons) {
    button.addEventListener('click', () => {
        for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
        const {src, caption} = button.dataset;
        const img = document.querySelector('#shot');
        img.src = src;
        img.alt = caption;
        document.querySelector('#zoom').href = src;
        document.querySelector('figcaption').textContent = caption;
    });
}

document.addEventListener("DOMContentLoaded", () => {
  // Subtle 3D mouse tilt on Hero PORTFOLIO after intro reveal
  const hero = document.querySelector(".hero");
  const heroTitle = document.querySelector(".hero h1");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (hero && heroTitle && !prefersReducedMotion) {
    let introDone = false;
    setTimeout(() => {
      introDone = true;
      heroTitle.style.animation = "none";
      heroTitle.style.opacity = "1";
    }, 2200);

    hero.addEventListener("mousemove", (e) => {
      if (!introDone) return;
      const rect = hero.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      const rotateY = x * 14;
      const rotateX = -y * 12;
      heroTitle.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(20px)`;
    });

    hero.addEventListener("mouseleave", () => {
      if (!introDone) return;
      heroTitle.style.transform = "rotateX(0deg) rotateY(0deg) translateZ(0px)";
    });
  }

  // Scroll-triggered 3D pop-up reveal for sections & cards
  const revealTargets = document.querySelectorAll(
    ".hero-details-inner, #about .figure, #about .text, #skills h2, .burgundy-card, .banner h2, .polaroid, .project, .project-note, #experience .text, #education .figure, .timeline li, #certificates h2, .cream-card, .resume-box, footer .footer-content"
  );

  if (revealTargets.length) {
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealTargets.forEach((el) => el.classList.add("in-view"));
    } else {
      revealTargets.forEach((el) => {
        el.classList.add("reveal");
        // Subtle stagger for sibling cards and timeline items
        if (el.matches(".burgundy-card, .cream-card, .timeline li")) {
          const siblings = Array.from(el.parentElement.children);
          const idx = siblings.indexOf(el);
          el.style.setProperty("--reveal-delay", `${idx * 110}ms`);
        }
      });

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in-view");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
      );

      revealTargets.forEach((el) => observer.observe(el));
    }
  }

  // Mobile navigation toggle
  const navToggle = document.querySelector(".nav-toggle");
  const navLinks = document.getElementById("nav-links");

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Print / Save Resume as PDF
  const resumeBtn = document.getElementById("download-resume-btn");
  if (resumeBtn) {
    resumeBtn.addEventListener("click", () => {
      window.print();
    });
  }

  // Contact form handling with mailto fallback
  const contactForm = document.getElementById("contact-form");
  const formStatus = document.getElementById("form-status");

  if (contactForm && formStatus) {
    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const name = contactForm.name.value.trim();
      const email = contactForm.email.value.trim();
      const subject = contactForm.subject.value.trim();
      const message = contactForm.message.value.trim();

      if (!name || !email || !subject || !message) {
        formStatus.textContent = "Please fill in all fields before sending.";
        return;
      }

      const mailtoSubject = encodeURIComponent(`[Portfolio] ${subject}`);
      const mailtoBody = encodeURIComponent(
        `Name: ${name}\nEmail: ${email}\n\n${message}`
      );

      formStatus.textContent = "Opening your email client to send the message...";
      window.location.href = `mailto:patilviraj112871@gmail.com?subject=${mailtoSubject}&body=${mailtoBody}`;
      contactForm.reset();
    });
  }
});

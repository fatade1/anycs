// ========================================
// Nigeria Civil Service Youths’ Forum (ANYCS)
// Main JavaScript & Interactive Controllers
// ========================================

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initDropdowns();
  initMobileMenu();
  initScrollAnimations();
  initVisualSwitcher();
  initInteractiveNigeriaMap();
  initAuthModal();
  initPrivacyModal();
  initFaqAccordion();
  initProjectFilters();
  initTabs();
  initCategorySwitch();
  initForms();
  populateStateDropdowns();
  initDynamicProjects();
  initProjectGalleryModal();
  initDynamicResources();
  initDynamicMediaGallery();
  initMemberAuthSystem();
  syncPublicContentFromSupabaseCloud();
});

// ---- Navbar scroll effect & active page highlighting ----
function initNavbar() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  const handleScroll = () => {
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  };

  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  // Smooth local preview support for Discover Our Mission canonical link
  const discoverBtn = document.getElementById('btnDiscoverMission');
  if (discoverBtn) {
    discoverBtn.addEventListener('click', (e) => {
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1' || window.location.protocol === 'file:') {
        e.preventDefault();
        window.location.href = 'about.html#vision-mission';
      }
    });
  }

  // Active link highlighting
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  
  document.querySelectorAll('.navbar__link').forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPath || (currentPath === '' && href === 'index.html')) {
      link.classList.add('active');
    }
  });

  // Highlight parent dropdown if child is active
  document.querySelectorAll('.navbar__dropdown').forEach(dropdown => {
    const subLinks = dropdown.querySelectorAll('.dropdown-link');
    subLinks.forEach(sub => {
      const href = sub.getAttribute('href') || '';
      const page = href.split('#')[0];
      if (page && (page === currentPath || (currentPath === '' && page === 'index.html'))) {
        const toggle = dropdown.querySelector('.navbar__dropdown-toggle');
        if (toggle) toggle.classList.add('active');
      }
    });
  });
}

// ---- Accessible Dropdown Menus ----
function initDropdowns() {
  const dropdowns = document.querySelectorAll('.navbar__dropdown');

  dropdowns.forEach(dropdown => {
    const toggle = dropdown.querySelector('.navbar__dropdown-toggle');
    const menu = dropdown.querySelector('.navbar__dropdown-menu');
    if (!toggle || !menu) return;

    // Mobile / click toggle
    toggle.addEventListener('click', (e) => {
      // In mobile view, toggle accordion
      if (window.innerWidth <= 991) {
        e.preventDefault();
        const isOpen = dropdown.classList.contains('open');
        // close other open dropdowns in mobile nav
        dropdowns.forEach(d => {
          if (d !== dropdown) {
            d.classList.remove('open');
            const otherToggle = d.querySelector('.navbar__dropdown-toggle');
            if (otherToggle) otherToggle.setAttribute('aria-expanded', 'false');
          }
        });
        dropdown.classList.toggle('open', !isOpen);
        toggle.setAttribute('aria-expanded', !isOpen ? 'true' : 'false');
      }
    });

    // Keyboard support: Escape closes menu
    dropdown.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        dropdown.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  });

  // Click outside to close dropdowns
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.navbar__dropdown')) {
      dropdowns.forEach(d => {
        d.classList.remove('open');
        const toggle = d.querySelector('.navbar__dropdown-toggle');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
      });
    }
  });
}

// ---- Mobile Menu Drawer ----
function initMobileMenu() {
  const toggle = document.querySelector('.navbar__toggle');
  const links = document.querySelector('.navbar__links');
  const overlay = document.querySelector('.mobile-overlay');
  if (!toggle || !links) return;

  const closeMenu = () => {
    toggle.classList.remove('active');
    links.classList.remove('open');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = '';
  };

  toggle.addEventListener('click', () => {
    const isOpen = links.classList.contains('open');
    if (isOpen) {
      closeMenu();
    } else {
      toggle.classList.add('active');
      links.classList.add('open');
      if (overlay) overlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
  });

  if (overlay) {
    overlay.addEventListener('click', closeMenu);
  }

  // Close when clicking simple direct links (not dropdown toggles)
  links.querySelectorAll('.navbar__link:not(.navbar__dropdown-toggle), .dropdown-link').forEach(link => {
    link.addEventListener('click', () => {
      if (window.innerWidth <= 991) {
        closeMenu();
      }
    });
  });
}

// ---- Scroll Animations ----
function initScrollAnimations() {
  const elements = document.querySelectorAll('.fade-in:not(.visible)');
  if (!elements.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  elements.forEach(el => observer.observe(el));
}
window.refreshScrollAnimations = initScrollAnimations;

// ---- Visual Switcher (Nigeria Network Map vs African Youths Photo) ----
function initVisualSwitcher() {
  const buttons = document.querySelectorAll('.visual-switcher__btn');
  if (!buttons.length) return;

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetPaneId = btn.getAttribute('data-target');
      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      document.querySelectorAll('.visual-pane').forEach(pane => {
        pane.classList.remove('active');
      });

      const targetPane = document.getElementById(targetPaneId);
      if (targetPane) {
        targetPane.classList.add('active');
      }
    });
  });
}

// ---- Interactive Nigeria Map Nodes Data & Tooltips ----
const stateData = {
  fct: { name: 'Abuja (FCT)', tier: 'Federal Secretariat', members: '1,450+ Youths', track: 'Central Policy Secretariat & Track A Host', status: 'National HQ' },
  lagos: { name: 'Lagos State', tier: 'State & Federal MDAs', members: '890+ Youths', track: 'ICT, Digital Skills & Commerce (Track A)', status: 'Active Chapter' },
  kano: { name: 'Kano State', tier: 'State & LGA Services', members: '640+ Youths', track: 'Public Administration & Capacity Development', status: 'Active Chapter' },
  rivers: { name: 'Rivers State', tier: 'State & Federal MDAs', members: '580+ Youths', track: 'Energy, Environment & Climate Resilience', status: 'Active Chapter' },
  kaduna: { name: 'Kaduna State', tier: 'State & Federal MDAs', members: '520+ Youths', track: 'Civil Service Innovation & Governance', status: 'Active Chapter' },
  enugu: { name: 'Enugu State', tier: 'State & LGA Services', members: '460+ Youths', track: 'Health, Wellbeing & Civic Engagement', status: 'Active Chapter' },
  oyo: { name: 'Oyo State', tier: 'State & Federal MDAs', members: '530+ Youths', track: 'Agriculture & Food Security Initiatives', status: 'Active Chapter' },
  borno: { name: 'Borno State', tier: 'State & LGA Services', members: '320+ Youths', track: 'Education & Community Recovery Programs', status: 'Active Chapter' },
  plateau: { name: 'Plateau State', tier: 'State Services', members: '380+ Youths', track: 'Agro-Allied & Youth Leadership Hub', status: 'Active Chapter' },
  sokoto: { name: 'Sokoto State', tier: 'State & LGA Services', members: '310+ Youths', track: 'Public Welfare & Structured Seminars', status: 'Active Chapter' },
  delta: { name: 'Delta State', tier: 'State & LGA Services', members: '440+ Youths', track: 'Skills Acquisition & ICT Training', status: 'Active Chapter' },
  crossriver: { name: 'Cross River State', tier: 'State & Federal Agencies', members: '360+ Youths', track: 'Eco-Tourism & Environmental Policy', status: 'Active Chapter' }
};

function initInteractiveNigeriaMap() {
  const mapNodes = document.querySelectorAll('.state-node');
  const infoToast = document.getElementById('mapInfoToast');
  if (!mapNodes.length || !infoToast) return;

  mapNodes.forEach(node => {
    node.addEventListener('mouseenter', () => {
      const key = node.getAttribute('data-state');
      const data = stateData[key];
      if (data) {
        infoToast.innerHTML = `<span><strong>${data.name}</strong> • ${data.members} (${data.tier})</span> <span style="color: var(--color-accent); font-weight:700;">${data.status}</span>`;
      }
    });

    node.addEventListener('click', () => {
      const key = node.getAttribute('data-state');
      const data = stateData[key];
      if (data) {
        showToast(`${data.name}: ${data.members} engaged in ${data.track}`);
      }
    });
  });
}

// ---- Sign In Modal & Auth Controls ----
function initAuthModal() {
  const modal = document.getElementById('signInModal');
  if (!modal) return;

  const openModal = (e) => {
    if (e) e.preventDefault();
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    const firstInput = modal.querySelector('input');
    if (firstInput) setTimeout(() => firstInput.focus(), 100);
  };

  const closeModal = () => {
    modal.classList.remove('open');
    document.body.style.overflow = '';
  };

  // Expose global programmatic opener with pre-filled Member ID
  window.openSignInWithMemberId = function(memberId) {
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    const idInput = modal.querySelector('#modalMemberId');
    const passInput = modal.querySelector('#modalPassword');
    if (idInput && memberId) {
      idInput.value = memberId;
      if (passInput) {
        setTimeout(() => passInput.focus(), 150);
      }
    } else if (idInput) {
      setTimeout(() => idInput.focus(), 150);
    }
  };

  // Triggers
  document.querySelectorAll('[data-open-signin]').forEach(btn => {
    btn.addEventListener('click', openModal);
  });

  const closeBtn = modal.querySelector('.modal-close-btn');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      closeModal();
    }
  });

  // Password toggle
  const toggleBtn = modal.querySelector('.password-toggle-btn');
  const passInput = modal.querySelector('#modalPassword');
  if (toggleBtn && passInput) {
    toggleBtn.addEventListener('click', () => {
      const isPassword = passInput.getAttribute('type') === 'password';
      passInput.setAttribute('type', isPassword ? 'text' : 'password');
      toggleBtn.innerHTML = isPassword
        ? (typeof getIconSvg === 'function' ? getIconSvg('eye-off', { size: 18 }) : '<i data-lucide="eye-off"></i>')
        : (typeof getIconSvg === 'function' ? getIconSvg('eye', { size: 18 }) : '<i data-lucide="eye"></i>');
    });
  }

  // Sign In Form Submission
  const authForm = modal.querySelector('#modalAuthForm');
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const idInput = authForm.querySelector('#modalMemberId');
      const passVal = passInput ? passInput.value : '';
      const rememberCheckbox = authForm.querySelector('#rememberMe');
      const submitBtn = authForm.querySelector('button[type="submit"]');

      const identifier = idInput ? idInput.value.trim() : '';
      if (!identifier || !passVal.trim()) {
        showToast('Please enter both your Membership ID / Email and Password.', 'error');
        return;
      }

      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Verifying credentials...</span>`;
      }

      try {
        if (!window.NCSYF_AUTH) {
          throw new Error('Authentication service is initializing. Please try again.');
        }

        const res = await window.NCSYF_AUTH.signIn({
          identifier: identifier,
          password: passVal,
          rememberMe: rememberCheckbox ? rememberCheckbox.checked : true
        });

        const memberName = res.profile ? `${res.profile.firstName} ${res.profile.lastName}` : (res.user.email || 'Member');
        showToast(`Welcome back, ${memberName}! Signed in successfully.`, 'success');

        closeModal();

        // Update navbar state immediately across the current page without reloading
        await updateNavbarAuthState();

        // If on signin page, redirect to dashboard
        if (window.location.pathname.endsWith('signin.html')) {
          window.location.href = 'dashboard.html';
        }
      } catch (err) {
        showToast(err.message || 'Authentication failed. Please check your credentials.', 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });
  }

  // Forgot password flow inside modal
  const forgotBtn = modal.querySelector('#forgotPasswordLink');
  const forgotSection = modal.querySelector('#forgotPasswordSection');
  const authMainSection = modal.querySelector('#authMainSection');
  const backToSignIn = modal.querySelector('#backToSignInBtn');

  if (forgotBtn && forgotSection && authMainSection) {
    forgotBtn.addEventListener('click', (e) => {
      e.preventDefault();
      authMainSection.style.display = 'none';
      forgotSection.style.display = 'block';
    });
  }

  if (backToSignIn && forgotSection && authMainSection) {
    backToSignIn.addEventListener('click', (e) => {
      e.preventDefault();
      forgotSection.style.display = 'none';
      authMainSection.style.display = 'block';
    });
  }

  const forgotForm = modal.querySelector('#forgotPasswordForm');
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const emailField = forgotForm.querySelector('#resetEmail');
      const identifier = emailField ? emailField.value.trim() : '';
      if (!identifier) {
        showToast('Please enter your registered email address or Membership ID.', 'error');
        return;
      }
      try {
        if (window.NCSYF_AUTH) {
          await window.NCSYF_AUTH.resetPassword(identifier);
        }
        showToast(`Password recovery instructions dispatched to ${identifier}.`, 'success');
        forgotSection.style.display = 'none';
        authMainSection.style.display = 'block';
      } catch (err) {
        showToast(err.message || 'Could not send recovery instructions. Please try again.', 'error');
      }
    });
  }
}

// ---- Privacy Notice Modal Controller ----
function initPrivacyModal() {
  const modal = document.getElementById('privacyModal');
  if (!modal) return;

  const openModal = (e) => {
    if (e) e.preventDefault();
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = (e) => {
    if (e) e.preventDefault();
    modal.classList.remove('open');
    document.body.style.overflow = '';
  };

  document.querySelectorAll('[data-open-privacy], .privacy-modal-trigger').forEach(trigger => {
    trigger.addEventListener('click', openModal);
  });

  const closeBtns = modal.querySelectorAll('.modal-close-btn, [data-close-privacy]');
  closeBtns.forEach(btn => {
    btn.addEventListener('click', closeModal);
  });

  const consentAgreeBtn = modal.querySelector('#privacyModalAgreeBtn');
  if (consentAgreeBtn) {
    consentAgreeBtn.addEventListener('click', () => {
      const checkbox = document.getElementById('consentPrivacy');
      if (checkbox) {
        checkbox.checked = true;
      }
      closeModal();
      showToast('Privacy Notice acknowledged and consent marked.', 'success');
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      closeModal();
    }
  });
}

// ---- FAQs Accordion ----
function initFaqAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');
  if (!faqItems.length) return;

  faqItems.forEach(item => {
    const questionBtn = item.querySelector('.faq-question');
    if (!questionBtn) return;

    questionBtn.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      faqItems.forEach(i => i.classList.remove('open'));
      if (!isOpen) {
        item.classList.add('open');
      }
    });
  });
}

// ---- Project Sector Filters ----
function initProjectFilters() {
  const filterBtns = document.querySelectorAll('.sector-filter-btn');
  const cards = document.querySelectorAll('.sector-card');
  if (!filterBtns.length || !cards.length) return;

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-filter');
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      cards.forEach(card => {
        if (filter === 'all' || card.getAttribute('data-sector') === filter) {
          card.style.display = 'flex';
        } else {
          card.style.display = 'none';
        }
      });
    });
  });
}

// ---- Generic Tab Controller ----
function initTabs() {
  const tabButtons = document.querySelectorAll('.tab');
  if (!tabButtons.length) return;

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
      });

      const targetContent = document.getElementById(target);
      if (targetContent) targetContent.classList.add('active');
    });
  });
}

// ---- Form Validations ----
function initForms() {
  const memberForm = document.getElementById('membershipForm');
  if (memberForm) {
    memberForm.addEventListener('submit', handleMembershipSubmit);
  }

  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', handleContactSubmit);
  }

  const consentBoxes = document.querySelectorAll('.consent-box input[type="checkbox"]');
  consentBoxes.forEach(cb => {
    cb.addEventListener('change', () => {
      if (cb.checked) {
        const box = cb.closest('.consent-box');
        if (box) box.classList.remove('error');
      }
    });
  });
}

// ---- Membership Category Dynamic Switcher ----
function initCategorySwitch() {
  const memberForm = document.getElementById('membershipForm');
  if (!memberForm) return;

  const radios = memberForm.querySelectorAll('input[name="memberType"]');
  const fullFields = document.getElementById('fullMemberFields');
  const associateFields = document.getElementById('associateMemberFields');
  const stepNum = document.getElementById('portalSecurityStepNum');
  const criteriaText = document.getElementById('criteriaCheckboxLabel');
  const submitBtn = document.getElementById('submitRegBtn');
  const cardFull = document.getElementById('cardMemberFull');
  const cardAssociate = document.getElementById('cardMemberAssociate');

  function updateCategory(type) {
    const isAssociate = type === 'associate';

    if (isAssociate) {
      if (fullFields) {
        fullFields.style.display = 'none';
        fullFields.querySelectorAll('input, select').forEach(el => {
          el.disabled = true;
          el.classList.remove('error');
        });
      }
      if (associateFields) {
        associateFields.style.display = 'block';
        associateFields.querySelectorAll('input, select').forEach(el => {
          el.disabled = false;
        });
        const assocInput = document.getElementById('associateMemberId');
        if (assocInput) assocInput.required = true;
      }

      if (stepNum) stepNum.textContent = '3';
      if (criteriaText) {
        criteriaText.textContent = 'I confirm that I am enrolling under the Associate / Alumni Member category (after 35 years of age), and that my provided Membership ID or civil service record is authentic.';
      }
      if (submitBtn) submitBtn.textContent = 'Submit Application';

      if (cardFull) {
        cardFull.style.borderColor = 'rgba(15, 69, 48, 0.15)';
        cardFull.style.background = 'var(--color-bg-page)';
      }
      if (cardAssociate) {
        cardAssociate.style.borderColor = 'var(--color-primary)';
        cardAssociate.style.background = 'rgba(15, 69, 48, 0.05)';
      }
    } else {
      if (fullFields) {
        fullFields.style.display = 'block';
        fullFields.querySelectorAll('input, select').forEach(el => {
          el.disabled = false;
        });
      }
      if (associateFields) {
        associateFields.style.display = 'none';
        associateFields.querySelectorAll('input, select').forEach(el => {
          el.disabled = true;
          el.classList.remove('error');
        });
        const assocInput = document.getElementById('associateMemberId');
        if (assocInput) assocInput.required = false;
      }

      if (stepNum) stepNum.textContent = '4';
      if (criteriaText) {
        criteriaText.textContent = 'I confirm that I meet the age and serving civil servant criteria, and that all information provided is accurate and verifiable by my MDA.';
      }
      if (submitBtn) submitBtn.textContent = 'Submit Registration';

      if (cardFull) {
        cardFull.style.borderColor = 'var(--color-primary)';
        cardFull.style.background = 'rgba(15, 69, 48, 0.05)';
      }
      if (cardAssociate) {
        cardAssociate.style.borderColor = 'rgba(15, 69, 48, 0.15)';
        cardAssociate.style.background = 'var(--color-bg-page)';
      }
    }
  }

  radios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      updateCategory(e.target.value);
    });
  });

  // Handle external links targeting a specific category (e.g., from classes cards)
  document.querySelectorAll('[data-select-category]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-select-category');
      const targetRadio = memberForm.querySelector(`input[name="memberType"][value="${cat}"]`);
      if (targetRadio) {
        targetRadio.checked = true;
        updateCategory(cat);
      }
    });
  });

  // Initialize on load
  const checked = memberForm.querySelector('input[name="memberType"]:checked');
  if (checked) {
    updateCategory(checked.value);
  }
}

async function handleMembershipSubmit(e) {
  e.preventDefault();
  const form = e.target;

  form.querySelectorAll('.form-input, .form-select').forEach(input => {
    input.classList.remove('error');
  });
  form.querySelectorAll('.consent-box').forEach(box => {
    box.classList.remove('error');
  });

  let isValid = true;
  const memberType = form.querySelector('input[name="memberType"]:checked')?.value || 'full';

  // Validate active non-disabled required inputs
  form.querySelectorAll('[required]:not(:disabled)').forEach(input => {
    if (input.type === 'checkbox') {
      if (!input.checked) {
        const box = input.closest('.consent-box');
        if (box) box.classList.add('error');
        isValid = false;
      }
    } else if (!input.value.trim()) {
      input.classList.add('error');
      isValid = false;
    }
  });

  // Category specific checks
  if (memberType === 'full') {
    // Verify age between 18 and 35 per Forum criteria
    const dobInput = form.querySelector('input[type="date"]');
    if (dobInput && dobInput.value) {
      const dob = new Date(dobInput.value);
      const today = new Date();
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
      }
      if (age < 18 || age > 35) {
        showToast('Full Membership requires serving civil servants aged 18 to 35 years. Please select the Associate Member category if over 35.', 'error');
        dobInput.classList.add('error');
        isValid = false;
      }
    }

    // Email validation
    const emailField = form.querySelector('input[type="email"]');
    if (emailField && emailField.value.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailField.value.trim())) {
        emailField.classList.add('error');
        isValid = false;
      }
    }
  } else if (memberType === 'associate') {
    const assocInput = form.querySelector('#associateMemberId');
    if (assocInput && !assocInput.value.trim()) {
      assocInput.classList.add('error');
      isValid = false;
    }
  }

  // Password confirmation check
  const pwd = form.querySelector('#password');
  const confirmPwd = form.querySelector('#confirmPassword');
  if (!pwd || !pwd.value || pwd.value.trim().length < 8) {
    if (pwd) pwd.classList.add('error');
    showToast('Password is required and must be at least 8 characters long.', 'error');
    isValid = false;
  } else if (!confirmPwd || pwd.value !== confirmPwd.value) {
    if (confirmPwd) confirmPwd.classList.add('error');
    showToast('Passwords do not match. Please re-enter your password.', 'error');
    isValid = false;
  }

  if (!isValid) {
    showToast('Please check the required fields and verify your credentials.', 'error');
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>Chartering Application...</span>';
  }

  // Synchronize new registration so it instantly appears in Cloud Supabase and the Admin Portal (/admin)
  let newMemberRecord = null;
  let isReapplication = false;

  try {
    const now = new Date();
    const dateStr = now.toISOString().replace('T', ' ').substring(0, 19);
    const randomSuffix = Math.floor(100 + Math.random() * 900);

    const STORAGE_KEY_MEMBERS = 'ncsyf_registered_members';
    const existing = localStorage.getItem(STORAGE_KEY_MEMBERS);
    let membersList = [];
    if (existing) {
      try {
        membersList = JSON.parse(existing);
        if (!Array.isArray(membersList)) membersList = [];
      } catch (err) {
        membersList = [];
      }
    }

    if (memberType === 'associate') {
      const assocStaffId = form.querySelector('#associateMemberId')?.value.trim() || `ANYCS-ASC-${randomSuffix}`;
      const birthYear = String(new Date().getFullYear() - 38);
      let assignedMemberId;
      if (window.NCSYF_DB && window.NCSYF_DB.members && typeof window.NCSYF_DB.members.allocateNextMemberId === 'function') {
        assignedMemberId = await window.NCSYF_DB.members.allocateNextMemberId(birthYear);
      } else {
        assignedMemberId = `NCSYF-${birthYear}-${randomSuffix}`;
      }

      newMemberRecord = {
        id: assignedMemberId,
        memberId: assignedMemberId,
        firstName: 'Associate',
        lastName: `Member (${assocStaffId})`,
        category: 'associate',
        memberTypeLabel: 'Associate Member (After 35 yrs / Alumni)',
        dob: 'Over 35 yrs',
        age: 38,
        gender: 'Serving / Senior Officer',
        phone: 'Portal Access Requested',
        email: assocStaffId.toLowerCase().replace(/[^a-z0-9]/g, '') + '@civilservice.gov.ng',
        tier: 'associate',
        tierLabel: 'Associate / Alumni Roster',
        mda: 'Civil Service Alumni / Senior Service Officer',
        stateChapter: 'National Secretariat',
        staffId: assocStaffId,
        docType: 'alumni_id',
        docTypeLabel: 'Associate / Alumni Membership Credential',
        status: 'pending',
        registeredAt: dateStr
      };
    } else {
      const fName = form.querySelector('#firstName')?.value.trim() || 'Serving';
      const lName = form.querySelector('#lastName')?.value.trim() || 'Officer';
      const dobVal = form.querySelector('#dob')?.value || '';
      let calcAge = 28;
      let birthYear = '1998';
      if (dobVal && dobVal.includes('-')) {
        const parts = dobVal.split('-');
        if (parts[0] && parts[0].length === 4) {
          birthYear = parts[0];
          calcAge = now.getFullYear() - parseInt(parts[0], 10);
        }
      }
      const genderVal = form.querySelector('#gender')?.value || 'N/A';
      const phoneVal = form.querySelector('#phone')?.value.trim() || 'N/A';
      const emailVal = form.querySelector('#email')?.value.trim() || 'N/A';
      const tierVal = form.querySelector('#tierOfGovernment')?.value || 'federal';
      const tierLabels = {
        federal: 'Federal Government MDA',
        state: 'State Government MDA',
        lga: 'Local Government Council'
      };
      const mdaVal = form.querySelector('#mdaName')?.value.trim() || 'Federal MDA';
      const stateVal = form.querySelector('#stateChapter')?.value || 'FCT Abuja';
      const staffIdVal = form.querySelector('#staffId')?.value.trim() || `CIV-${randomSuffix}`;

      let assignedMemberId;
      if (window.NCSYF_DB && window.NCSYF_DB.members && typeof window.NCSYF_DB.members.allocateNextMemberId === 'function') {
        assignedMemberId = await window.NCSYF_DB.members.allocateNextMemberId(birthYear);
      } else {
        assignedMemberId = `NCSYF-${birthYear}-${randomSuffix}`;
      }

      newMemberRecord = {
        id: assignedMemberId,
        memberId: assignedMemberId,
        firstName: fName,
        lastName: lName,
        category: 'full',
        memberTypeLabel: 'Full Member (18–35 yrs)',
        dob: dobVal,
        age: calcAge,
        gender: genderVal,
        phone: phoneVal,
        email: emailVal,
        tier: tierVal,
        tierLabel: tierLabels[tierVal] || 'Public Service',
        mda: mdaVal,
        stateChapter: stateVal,
        staffId: staffIdVal,
        status: 'pending',
        registeredAt: dateStr
      };
    }

    // Check if applicant previously had an application (matching email or staffId)
    const prevIndex = membersList.findIndex(m => 
      (m.email && newMemberRecord.email && m.email.toLowerCase() === newMemberRecord.email.toLowerCase()) ||
      (m.staffId && newMemberRecord.staffId && m.staffId.toLowerCase() === newMemberRecord.staffId.toLowerCase())
    );

    if (prevIndex !== -1 && membersList[prevIndex].status === 'disapproved') {
      isReapplication = true;
      newMemberRecord.id = membersList[prevIndex].id; // Retain original ID
      newMemberRecord.memberId = membersList[prevIndex].memberId || membersList[prevIndex].id;
      newMemberRecord.reappliedAt = dateStr;
      newMemberRecord.previousDisapproval = membersList[prevIndex].disapprovedReason || 'Previous verification issue';
      membersList[prevIndex] = newMemberRecord;
    } else {
      membersList.unshift(newMemberRecord);
    }

    // Validate chosen password
    const passwordInput = form.querySelector('#password');
    const userPass = passwordInput && passwordInput.value ? passwordInput.value.trim() : '';
    if (!userPass || userPass.length < 8) {
      showToast('Password is required and must be at least 8 characters long.', 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
      return;
    }

    // Persist applicant auth identity & database profile synchronously
    if (window.NCSYF_AUTH && newMemberRecord.email) {
      const authRes = await window.NCSYF_AUTH.signUp({
        email: newMemberRecord.email,
        password: userPass,
        memberProfile: newMemberRecord
      });
      if (authRes && authRes.memberProfile && authRes.memberProfile.memberId) {
        newMemberRecord.memberId = authRes.memberProfile.memberId;
        newMemberRecord.id = authRes.memberProfile.memberId;
        if (membersList.length > 0) {
          membersList[0].memberId = authRes.memberProfile.memberId;
          membersList[0].id = authRes.memberProfile.memberId;
        }
      }
      console.log('✅ Auth identity & profile chartered in Supabase Cloud for:', newMemberRecord.email);
    }

    localStorage.setItem(STORAGE_KEY_MEMBERS, JSON.stringify(membersList));

    const finalMemberId = newMemberRecord.memberId;
    if (isReapplication) {
      showToast(`Corrected reapplication submitted for Member ID: ${finalMemberId}.`, 'success');
    } else {
      showToast(`Registration chartered! Membership ID: ${finalMemberId}.`, 'success');
    }

    // Dispatch Transactional Emails via Zoho ZeptoMail (Asynchronous & Non-Blocking)
    if (window.NCSYF_EMAIL && newMemberRecord && newMemberRecord.email) {
      try {
        window.NCSYF_EMAIL.sendRegistrationAcknowledgement(newMemberRecord);
        window.NCSYF_EMAIL.sendAdminNewApplicationAlert(newMemberRecord);
        console.log('📧 Registration acknowledgement & admin alerts queued for:', newMemberRecord.memberId);
      } catch (emailErr) {
        console.warn('[NCSYF Email] Registration notification notice:', emailErr);
      }
    }

    // Display the dedicated success modal and inline credentials card
    showRegistrationSuccessUI(newMemberRecord, isReapplication);
    form.reset();

    // Reset to default Full Member state
    const defaultRadio = form.querySelector('input[name="memberType"][value="full"]');
    if (defaultRadio) {
      defaultRadio.checked = true;
      defaultRadio.dispatchEvent(new Event('change'));
    }
  } catch (regErr) {
    console.error('Registration processing notice:', regErr);
    showToast(regErr.message || 'Registration could not be completed. Please verify your details or sign in.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
  }
}

// ---- Copy to Clipboard Helper with Visual & Haptic Feedback ----
window.copyTextToClipboard = async function(text, btnElement) {
  let copied = false;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (err) {
      copied = false;
    }
  }

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      copied = false;
    }
  }

  if (copied) {
    if (btnElement) {
      const originalHtml = btnElement.innerHTML;
      btnElement.classList.add('copied');
      btnElement.innerHTML = `${typeof getIconSvg === 'function' ? getIconSvg('check', { size: 15 }) : '✓'} <span>Copied!</span>`;
      setTimeout(() => {
        btnElement.classList.remove('copied');
        btnElement.innerHTML = originalHtml;
      }, 3000);
    }
    showToast(`Copied ${text} to clipboard!`, 'success');
  } else {
    showToast('Could not copy automatically. Please copy the ID manually.', 'error');
  }
};

// ---- Registration Success Modal & Inline Credentials Renderer ----
function showRegistrationSuccessUI(record, isReapplication = false) {
  if (!record) return;

  const memberId = record.memberId || record.id || 'NCSYF-2026-0001';
  const fullName = `${record.firstName || ''} ${record.lastName || ''}`.trim() || 'Serving Officer';
  const email = record.email || 'your registered email';
  const categoryLabel = record.memberTypeLabel || (record.category === 'associate' ? 'Associate Member (After 35 yrs / Alumni)' : 'Full Member (18–35 yrs)');
  const mda = record.mda || 'Civil Service of Nigeria';
  const staffId = record.staffId || 'Not Applicable';

  // 1. Populate and open the Registration Success Modal
  const modal = document.getElementById('registrationSuccessModal');
  if (modal) {
    const elId = modal.querySelector('#successMemberIdDisplay');
    const elEmail = modal.querySelector('#successApplicantEmail');
    const elName = modal.querySelector('#successApplicantName');
    const elCat = modal.querySelector('#successApplicantCategory');
    const elMda = modal.querySelector('#successApplicantMda');
    const elStaff = modal.querySelector('#successApplicantStaffId');
    const elHeading = modal.querySelector('#regSuccessHeading');

    if (elId) elId.textContent = memberId;
    if (elEmail) elEmail.textContent = email;
    if (elName) elName.textContent = fullName;
    if (elCat) elCat.textContent = categoryLabel;
    if (elMda) elMda.textContent = mda;
    if (elStaff) elStaff.textContent = staffId;
    if (elHeading && isReapplication) {
      elHeading.textContent = 'Reapplication Submitted Successfully!';
    }

    // Copy Button inside Modal
    const btnCopy = modal.querySelector('#btnCopySuccessId');
    if (btnCopy) {
      btnCopy.onclick = (e) => {
        e.preventDefault();
        window.copyTextToClipboard(memberId, btnCopy);
      };
    }

    // Sign In Button inside Modal: closes success modal & auto-fills sign-in modal
    const btnSignIn = modal.querySelector('#btnSuccessSignIn');
    if (btnSignIn) {
      btnSignIn.onclick = (e) => {
        e.preventDefault();
        modal.classList.remove('open');
        document.body.style.overflow = '';
        if (typeof window.openSignInWithMemberId === 'function') {
          window.openSignInWithMemberId(memberId);
          showToast(`Membership ID (${memberId}) auto-filled. Enter your password to sign in.`, 'success');
        }
      };
    }

    // Modal Close Triggers
    const closeBtns = modal.querySelectorAll('[data-close-reg-success], .modal-close-btn');
    closeBtns.forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        modal.classList.remove('open');
        document.body.style.overflow = '';
      };
    });

    modal.onclick = (e) => {
      if (e.target === modal) {
        modal.classList.remove('open');
        document.body.style.overflow = '';
      }
    };

    document.addEventListener('keydown', function onEscapeSuccessModal(e) {
      if (e.key === 'Escape' && modal.classList.contains('open')) {
        modal.classList.remove('open');
        document.body.style.overflow = '';
        document.removeEventListener('keydown', onEscapeSuccessModal);
      }
    });

    if (typeof refreshIcons === 'function') {
      refreshIcons(modal);
    }

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  // 2. Populate and reveal the In-Page Confirmation Banner
  const inlineBanner = document.getElementById('regSuccessInlineBanner');
  if (inlineBanner) {
    const elInlineId = inlineBanner.querySelector('#inlineSuccessMemberIdDisplay');
    const elInlineEmail = inlineBanner.querySelector('#inlineSuccessApplicantEmail');
    if (elInlineId) elInlineId.textContent = memberId;
    if (elInlineEmail) elInlineEmail.textContent = email;

    const btnInlineCopy = inlineBanner.querySelector('#btnCopyInlineSuccessId');
    if (btnInlineCopy) {
      btnInlineCopy.onclick = (e) => {
        e.preventDefault();
        window.copyTextToClipboard(memberId, btnInlineCopy);
      };
    }

    const btnInlineSignIn = inlineBanner.querySelector('#btnInlineSuccessSignIn');
    if (btnInlineSignIn) {
      btnInlineSignIn.onclick = (e) => {
        e.preventDefault();
        if (typeof window.openSignInWithMemberId === 'function') {
          window.openSignInWithMemberId(memberId);
          showToast(`Membership ID (${memberId}) auto-filled. Enter your password to sign in.`, 'success');
        }
      };
    }

    const btnRegisterAnother = inlineBanner.querySelector('#btnRegisterAnother');
    if (btnRegisterAnother) {
      btnRegisterAnother.onclick = (e) => {
        e.preventDefault();
        inlineBanner.style.display = 'none';
        const form = document.getElementById('membershipForm');
        if (form) {
          form.style.display = 'block';
          form.reset();
          const defaultRadio = form.querySelector('input[name="memberType"][value="full"]');
          if (defaultRadio) {
            defaultRadio.checked = true;
            defaultRadio.dispatchEvent(new Event('change'));
          }
          form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
    }

    if (typeof refreshIcons === 'function') {
      refreshIcons(inlineBanner);
    }

    inlineBanner.style.display = 'block';

    // Hide the form to prevent double-submissions and keep the interface focused
    const form = document.getElementById('membershipForm');
    if (form) {
      form.style.display = 'none';
    }

    // Smoothly scroll to the inline banner if modal is dismissed
    inlineBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function handleContactSubmit(e) {
  e.preventDefault();
  const form = e.target;

  form.querySelectorAll('.form-input, .form-textarea').forEach(input => {
    input.classList.remove('error');
  });

  let isValid = true;
  form.querySelectorAll('[required]').forEach(input => {
    if (!input.value.trim()) {
      input.classList.add('error');
      isValid = false;
    }
  });

  if (!isValid) {
    showToast('Please fill in all required fields.', 'error');
    return;
  }

  showToast('Message sent successfully to the Secretariat. We will respond promptly.', 'success');
  form.reset();
}

// ---- Toast Alert Notification ----
function showToast(message, type = 'success') {
  const existingToast = document.querySelector('.toast');
  if (existingToast) existingToast.remove();

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.style.background = type === 'error' ? '#DC2626' : '#0F4530';
  toast.style.border = '1px solid ' + (type === 'error' ? '#EF4444' : '#E9CE74');
  toast.style.color = '#FFFFFF';
  
  const iconHtml = typeof getIconSvg === 'function'
    ? getIconSvg(type === 'error' ? 'alert-triangle' : 'check', { size: 18 })
    : '';

  toast.innerHTML = `<span class="toast__icon">${iconHtml}</span><span>${message}</span>`;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// ---- 36 States + FCT Array ----
const nigeriaStates = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau',
  'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'
];

function populateStateDropdowns() {
  document.querySelectorAll('.state-select').forEach(select => {
    if (select.children.length <= 1) {
      nigeriaStates.forEach(state => {
        const option = document.createElement('option');
        option.value = state;
        option.textContent = state;
        select.appendChild(option);
      });
    }
  });
}

// ==========================================================================
// DYNAMIC PROJECTS (TRACK A SECTORS & TRACK B STATE CHAPTERS) CONTROLLER
// ==========================================================================
const DEFAULT_SITE_PROJECTS = [
  // Sector 01: Education and Youth Capacity Development (2 Projects)
  {
    id: 'PRJ-A01-1',
    track: 'Track A',
    title: 'Civil Service Digital Literacy & Onboarding Bootcamp',
    sector: 'Education and Youth Capacity Development',
    leadMda: 'Office of the Head of Civil Service of the Federation (OHCSF)',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-15',
    dateAdded: '2026-10-15',
    description: 'Modernizing civil service onboarding curricula and delivering hands-on administrative and digital literacy bootcamps across federal and state secretariats.',
    images: ['images/african-youth-civil-servants.jpg']
  },
  {
    id: 'PRJ-A01-2',
    track: 'Track A',
    title: 'Public Administration Mentorship & Executive Fellowship',
    sector: 'Education and Youth Capacity Development',
    leadMda: 'Public Service Institute of Nigeria (PSIN)',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-12-05',
    dateAdded: '2026-12-05',
    description: 'Structured inter-generational mentorship pairing young administrative officers with seasoned directors for policy drafting and executive leadership training.',
    images: ['images/gallery_national_summit.jpg']
  },

  // Sector 02: Health and Public Wellbeing (2 Projects)
  {
    id: 'PRJ-A02-1',
    track: 'Track A',
    title: 'Primary Healthcare Electronic Registry & Cold-Chain Track',
    sector: 'Health and Public Wellbeing',
    leadMda: 'National Primary Health Care Development Agency (NPHCDA)',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-09-28',
    dateAdded: '2026-09-28',
    description: 'Strengthening vaccine cold-chain reporting and primary healthcare facility monitoring by mobilizing young health officers across local government areas.',
    images: ['images/project_healthcare.jpg']
  },
  {
    id: 'PRJ-A02-2',
    track: 'Track A',
    title: 'Civil Servant Preventive Wellness & Mental Health Drive',
    sector: 'Health and Public Wellbeing',
    leadMda: 'Federal Ministry of Health & Social Welfare',
    status: 'completed',
    statusLabel: 'Completed',
    projectDate: '2026-08-19',
    dateAdded: '2026-08-19',
    description: 'Nationwide workplace health screening, NHIA insurance sensitization, and occupational wellness clinics conducted for serving public officers.',
    images: ['images/gallery_state_inauguration.jpg']
  },

  // Sector 03: Agriculture and Food Security (2 Projects)
  {
    id: 'PRJ-A03-1',
    track: 'Track A',
    title: 'Youth Agri-Tech Extension & Grain Logistics Cluster',
    sector: 'Agriculture and Food Security',
    leadMda: 'Federal Ministry of Agriculture & Food Security',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-09-20',
    dateAdded: '2026-09-20',
    description: 'Empowering young agricultural desk officers with satellite-guided crop monitoring, modern storage practices, and food distribution tracking.',
    images: ['images/project_agritech.jpg']
  },
  {
    id: 'PRJ-A03-2',
    track: 'Track A',
    title: 'Public Sector Agro-Allied Outgrower Cooperative',
    sector: 'Agriculture and Food Security',
    leadMda: 'National Agricultural Land Development Authority',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-11-24',
    dateAdded: '2026-11-24',
    description: 'Establishing regulated agro-processing and mechanized farming cooperatives for young civil servants across high-yield agricultural belts.',
    images: ['images/project_agritech.jpg']
  },

  // Sector 04: ICT, Innovation and Digital Skills (2 Projects)
  {
    id: 'PRJ-A04-1',
    track: 'Track A',
    title: 'Civil Service AI & Paperless Workflow Modernization Pilot',
    sector: 'ICT, Innovation and Digital Skills',
    leadMda: 'Federal Ministry of Communications, Innovation & Digital Economy / NITDA',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-09-15',
    dateAdded: '2026-09-15',
    description: 'Pioneering electronic records management, automated inter-ministerial workflows, and collaborative paperless administration across MDAs.',
    images: ['images/project_digital_office.jpg']
  },
  {
    id: 'PRJ-A04-2',
    track: 'Track A',
    title: 'MDA Cybersecurity Readiness & Data Protection Clinic',
    sector: 'ICT, Innovation and Digital Skills',
    leadMda: 'Nigeria Data Protection Commission (NDPC)',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-12-12',
    dateAdded: '2026-12-12',
    description: 'Technical readiness workshops equipping ministry IT officers with cybersecurity hygiene and NDPA 2023 citizen data protection compliance.',
    images: ['images/gallery_digital_training.jpg']
  },

  // Sector 05: Governance and Civic Engagement (2 Projects)
  {
    id: 'PRJ-A05-1',
    track: 'Track A',
    title: 'Public Service Transparency & Procurement Integrity Portal',
    sector: 'Governance and Civic Engagement',
    leadMda: 'Bureau of Public Procurement (BPP)',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-01',
    dateAdded: '2026-10-01',
    description: 'Open-government procurement analytics and ethics monitoring led by young procurement and audit officers to strengthen institutional accountability.',
    images: ['images/project_governance.jpg']
  },
  {
    id: 'PRJ-A05-2',
    track: 'Track A',
    title: 'Local Council Open Budgeting & Citizen Townhall Series',
    sector: 'Governance and Civic Engagement',
    leadMda: 'Cross-Tier Governance Working Group',
    status: 'completed',
    statusLabel: 'Completed',
    projectDate: '2026-07-30',
    dateAdded: '2026-07-30',
    description: 'Participatory citizen consultation briefings connecting young local government officers with community stakeholders on service delivery priorities.',
    images: ['images/gallery_national_summit.jpg']
  },

  // Sector 06: Energy, Environment and Climate Resilience (2 Projects)
  {
    id: 'PRJ-A06-1',
    track: 'Track A',
    title: 'Green Secretariat Solar Micro-Grid & Energy Audit',
    sector: 'Energy, Environment and Climate Resilience',
    leadMda: 'Rural Electrification Agency & Ministry of Power',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-11-28',
    dateAdded: '2026-11-28',
    description: 'Conducting public building energy efficiency audits and deploying clean solar backup systems across state and local government offices.',
    images: ['images/gallery_digital_training.jpg']
  },
  {
    id: 'PRJ-A06-2',
    track: 'Track A',
    title: 'National Civil Service Tree Planting & Climate Resilience Drive',
    sector: 'Energy, Environment and Climate Resilience',
    leadMda: 'Federal Ministry of Environment',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-10',
    dateAdded: '2026-10-10',
    description: 'Coordinated urban afforestation, watershed protection, and environmental sanitation campaigns across vulnerable ecological zones.',
    images: ['images/project_agritech.jpg']
  },

  // Sector 07: Industry, Entrepreneurship and Economic Empowerment (2 Projects)
  {
    id: 'PRJ-A07-1',
    track: 'Track A',
    title: 'MSME Regulatory Ease & One-Stop Trade Desk Reform',
    sector: 'Industry, Entrepreneurship and Economic Empowerment',
    leadMda: 'Federal Ministry of Industry, Trade & Investment',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-08',
    dateAdded: '2026-10-08',
    description: 'Streamlining business registration workflows and training young commercial desk officers on export documentation and MSME support.',
    images: ['images/project_governance.jpg']
  },
  {
    id: 'PRJ-A07-2',
    track: 'Track A',
    title: 'Young Civil Servants Financial Literacy & Cooperative Ventures',
    sector: 'Industry, Entrepreneurship and Economic Empowerment',
    leadMda: 'NCSYF Economic Empowerment Directorate',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-12-18',
    dateAdded: '2026-12-18',
    description: 'Structured investment literacy, lawful side-venture advisory, and thrift cooperative frameworks improving the economic resilience of young officers.',
    images: ['images/african-youth-civil-servants.jpg']
  },

  // Track B: State Chapter Projects (6 Seeded State Chapter Projects)
  {
    id: 'PRJ-B01',
    track: 'Track B',
    title: 'Federal Archives Digital Indexing',
    sector: 'Track B: FCT (Abuja)',
    stateChapter: 'FCT (Abuja)',
    leadMda: 'FCT (Abuja)',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-04',
    dateAdded: '2026-10-04',
    description: 'Digitization and structured indexing of policy circulars and historical service records across 14 Federal Ministries in Abuja.',
    images: ['images/project_digital_office.jpg']
  },
  {
    id: 'PRJ-B02',
    track: 'Track B',
    title: 'Citizens\' Service Experience Feedback Lab',
    sector: 'Track B: Lagos',
    stateChapter: 'Lagos',
    leadMda: 'Lagos',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-09-22',
    dateAdded: '2026-09-22',
    description: 'Deploying QR-enabled citizen feedback terminals across state licensing and public service desks to measure and improve responsiveness.',
    images: ['images/gallery_state_inauguration.jpg']
  },
  {
    id: 'PRJ-B03',
    track: 'Track B',
    title: 'LGA Records Modernization Workshop',
    sector: 'Track B: Kano',
    stateChapter: 'Kano',
    leadMda: 'Kano',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-12',
    dateAdded: '2026-10-12',
    description: 'Capacity-building workshops for local government council officers across 44 LGAs on computerized filing and revenue documentation.',
    images: ['images/gallery_digital_training.jpg']
  },
  {
    id: 'PRJ-B04',
    track: 'Track B',
    title: 'Coastal Environmental Sanitation Corps',
    sector: 'Track B: Rivers',
    stateChapter: 'Rivers',
    leadMda: 'Rivers',
    status: 'completed',
    statusLabel: 'Completed',
    projectDate: '2026-08-25',
    dateAdded: '2026-08-25',
    description: 'Youth civil servant environmental sanitation and mangrove restoration drive executed with the Rivers State Ministry of Environment.',
    images: ['images/project_agritech.jpg']
  },
  {
    id: 'PRJ-B05',
    track: 'Track B',
    title: 'Rural Primary Health Supply Monitoring',
    sector: 'Track B: Enugu',
    stateChapter: 'Enugu',
    leadMda: 'Enugu',
    status: 'ongoing',
    statusLabel: 'Ongoing',
    projectDate: '2026-10-19',
    dateAdded: '2026-10-19',
    description: 'Supply-chain tracking for rural primary health centers across Enugu State to prevent essential medicine stockouts.',
    images: ['images/project_healthcare.jpg']
  },
  {
    id: 'PRJ-B06',
    track: 'Track B',
    title: 'Agro-Allied Civil Servants Cooperative',
    sector: 'Track B: Oyo',
    stateChapter: 'Oyo',
    leadMda: 'Oyo',
    status: 'upcoming',
    statusLabel: 'Upcoming',
    projectDate: '2026-11-30',
    dateAdded: '2026-11-30',
    description: 'Establishing mechanized cassava and maize farming clusters for young civil servants in Oyo State to boost food sufficiency.',
    images: ['images/project_agritech.jpg']
  }
];

let activeGalleryImages = [];
let activeGalleryIndex = 0;
let activeOpenSectorCode = null;
let trackASectorsBound = false;

function resolvePublicMediaUrl(url) {
  if (!url || typeof url !== 'string') return 'images/project_digital_office.jpg';
  url = url.trim();
  if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return url.replace(/^(\.\.\/|\.\/)+/, '');
}

function escapeProjectHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getNormalizedProjectStatusMeta(status) {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'completed') {
    return { key: 'completed', label: 'Completed', cssClass: 'track-project-status--completed' };
  }
  if (s === 'upcoming' || s === 'planning') {
    return { key: 'upcoming', label: 'Upcoming', cssClass: 'track-project-status--upcoming' };
  }
  return { key: 'ongoing', label: 'Ongoing', cssClass: 'track-project-status--ongoing' };
}

function formatProjectDisplayDate(rawDate) {
  if (!rawDate) return '2026';
  const str = String(rawDate).trim();
  const parsed = new Date(str.length === 10 ? `${str}T00:00:00` : str);
  if (isNaN(parsed.getTime())) return str;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function reconcileTrackProjectsList(parsed) {
  if (!Array.isArray(parsed) || !parsed.length) return [...DEFAULT_SITE_PROJECTS];

  const legacyDemoIds = new Set(['PRJ-001', 'PRJ-002', 'PRJ-003', 'PRJ-004']);
  const hasV2TrackSeeds = parsed.some(p => p && typeof p.id === 'string' && (p.id.startsWith('PRJ-A') || p.id.startsWith('PRJ-B')));

  let result = parsed.filter(p => p && p.id);
  if (!hasV2TrackSeeds) {
    // Keep any custom admin-uploaded projects while replacing the 4 old v1 demo placeholders with the 20 Track A & B projects
    const customProjects = result.filter(p => !legacyDemoIds.has(p.id));
    result = [...customProjects, ...DEFAULT_SITE_PROJECTS];
  }

  result.forEach(p => {
    const defaultProj = DEFAULT_SITE_PROJECTS.find(s => s.id === p.id);
    if (defaultProj && (!p.images || !Array.isArray(p.images) || !p.images.length)) {
      p.images = [...defaultProj.images];
    }
    if (!p.images || !Array.isArray(p.images) || !p.images.length) {
      p.images = ['images/project_digital_office.jpg'];
    }
    if (!p.track) {
      p.track = String(p.sector || '').startsWith('Track B:') || (p.stateChapter && p.stateChapter.trim()) ? 'Track B' : 'Track A';
    }
    if (p.track === 'Track B' && !p.stateChapter) {
      p.stateChapter = String(p.sector || '').replace(/^Track B:\s*/i, '').trim() || p.leadMda || 'State Chapter';
    }
  });

  return result;
}

function getSiteProjects() {
  const data = localStorage.getItem('ncsyf_admin_projects');
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length) {
        const reconciled = reconcileTrackProjectsList(parsed);
        try { localStorage.setItem('ncsyf_admin_projects', JSON.stringify(reconciled)); } catch (e) {}
        return reconciled;
      }
    } catch (e) {}
  }
  return [...DEFAULT_SITE_PROJECTS];
}

function buildTrackProjectCardHtml(p, includeStateChapter) {
  const validImages = (p.images && Array.isArray(p.images))
    ? p.images.filter(img => typeof img === 'string' && img.trim().length > 0).map(img => resolvePublicMediaUrl(img))
    : [];
  const coverImg = validImages.length > 0 ? validImages[0] : 'images/project_digital_office.jpg';
  const statusMeta = getNormalizedProjectStatusMeta(p.status);
  const displayDate = formatProjectDisplayDate(p.projectDate || p.dateAdded);
  const rawChapter = p.stateChapter || String(p.sector || '').replace(/^Track B:\s*/i, '').trim() || 'State Chapter';
  const chapterLabel = /chapter/i.test(rawChapter) ? rawChapter : `${rawChapter} Chapter`;

  return `
    <article class="track-project-card" data-project-id="${escapeProjectHtml(p.id)}">
      <div class="track-project-card__media">
        <img src="${escapeProjectHtml(coverImg)}" alt="${escapeProjectHtml(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='images/project_digital_office.jpg';">
      </div>
      <div class="track-project-card__body">
        ${includeStateChapter ? `
          <span class="track-project-chapter-badge">
            <i data-lucide="map-pin" style="width: 13px; height: 13px;"></i>
            <span>${escapeProjectHtml(chapterLabel)}</span>
          </span>
        ` : ''}
        <div class="track-project-card__meta-top">
          <span class="track-project-status ${statusMeta.cssClass}">● ${escapeProjectHtml(statusMeta.label)}</span>
          <span class="track-project-date">
            <i data-lucide="calendar" style="width: 13px; height: 13px;"></i>
            <span>${escapeProjectHtml(displayDate)}</span>
          </span>
        </div>
        <h3 class="track-project-card__title">${escapeProjectHtml(p.title)}</h3>
        <p class="track-project-card__desc">${escapeProjectHtml(p.description)}</p>
      </div>
    </article>
  `;
}

function initDynamicProjects() {
  const sectorsGrid = document.getElementById('trackASectorsGrid');
  const trackBGrid = document.getElementById('trackBProjectsGrid');
  if (!sectorsGrid && !trackBGrid) return;

  const projects = getSiteProjects();

  // 1. Populate & Bind Track A Sector Drawers
  if (sectorsGrid) {
    const legacySectorMap = {
      'technology & innovation': 'ICT, Innovation and Digital Skills',
      'agriculture & food security': 'Agriculture and Food Security',
      'healthcare & social welfare': 'Health and Public Wellbeing',
      'governance & economy': 'Governance and Civic Engagement',
      'education & leadership': 'Education and Youth Capacity Development',
      'education & capacity building': 'Education and Youth Capacity Development',
      'energy & climate action': 'Energy, Environment and Climate Resilience'
    };

    const trackAProjects = projects.filter(p => {
      const isB = p.track === 'Track B' || String(p.sector || '').startsWith('Track B:');
      return !isB;
    });

    const sectorCards = sectorsGrid.querySelectorAll('.sector-card[data-sector-code]');

    function renderSectorDrawer(code) {
      const card = sectorsGrid.querySelector(`.sector-card[data-sector-code="${code}"]`);
      const drawer = document.getElementById(`sectorProjectsDrawer-${code}`);
      if (!card || !drawer) return;

      const sectorName = card.getAttribute('data-sector-name') || '';
      const matching = trackAProjects.filter(p => {
        const rawSec = String(p.sector || '').trim();
        const mappedSec = legacySectorMap[rawSec.toLowerCase()] || rawSec;
        return mappedSec.toLowerCase() === sectorName.toLowerCase();
      });

      drawer.innerHTML = `
        <div class="sector-projects-drawer__header">
          <div>
            <span style="font-size: var(--fs-xs); font-weight: 700; color: var(--color-accent-dark); text-transform: uppercase; letter-spacing: 1.5px;">National Priority Sector ${escapeProjectHtml(code)}</span>
            <h3 style="font-size: var(--fs-xl); color: var(--color-primary); margin: 4px 0 0;">${escapeProjectHtml(sectorName)}</h3>
          </div>
          <button type="button" class="btn btn--outline btn--sm" data-close-sector-drawer="${escapeProjectHtml(code)}" style="padding: 8px 16px;">
            <span>Close</span>
          </button>
        </div>
        ${matching.length ? `
          <div class="sector-projects-drawer__grid">
            ${matching.map(proj => buildTrackProjectCardHtml(proj, false)).join('')}
          </div>
        ` : `
          <p style="color: var(--color-gray); margin-bottom: 0;">No projects have been published under this sector yet.</p>
        `}
      `;

      const closeBtn = drawer.querySelector(`[data-close-sector-drawer="${code}"]`);
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSectorDrawer(code, true);
        });
      }

      if (typeof refreshIcons === 'function') {
        refreshIcons(drawer);
      }
    }

    function toggleSectorDrawer(code, forceClose = false) {
      const targetCard = sectorsGrid.querySelector(`.sector-card[data-sector-code="${code}"]`);
      const targetDrawer = document.getElementById(`sectorProjectsDrawer-${code}`);
      if (!targetCard || !targetDrawer) return;

      const isCurrentlyOpen = activeOpenSectorCode === code && targetDrawer.classList.contains('is-open');

      // Close all drawers
      sectorsGrid.querySelectorAll('.sector-card[data-sector-code]').forEach(c => {
        c.classList.remove('is-selected');
        c.setAttribute('aria-expanded', 'false');
      });
      sectorsGrid.querySelectorAll('.sector-projects-drawer').forEach(d => {
        d.classList.remove('is-open');
      });

      if (isCurrentlyOpen || forceClose) {
        activeOpenSectorCode = null;
        return;
      }

      activeOpenSectorCode = code;
      targetCard.classList.add('is-selected');
      targetCard.setAttribute('aria-expanded', 'true');
      renderSectorDrawer(code);
      targetDrawer.classList.add('is-open');
    }

    // Re-render all drawers in case data updated from Supabase
    sectorCards.forEach(card => {
      const code = card.getAttribute('data-sector-code');
      renderSectorDrawer(code);
      if (activeOpenSectorCode === code) {
        card.classList.add('is-selected');
        card.setAttribute('aria-expanded', 'true');
        const dr = document.getElementById(`sectorProjectsDrawer-${code}`);
        if (dr) dr.classList.add('is-open');
      }
    });

    if (!trackASectorsBound) {
      trackASectorsBound = true;
      sectorCards.forEach(card => {
        const code = card.getAttribute('data-sector-code');
        card.addEventListener('click', () => toggleSectorDrawer(code));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleSectorDrawer(code);
          }
        });
      });
    }
  }

  // 2. Populate Track B State Chapter Projects Grid
  if (trackBGrid) {
    const trackBProjects = projects.filter(p => {
      return p.track === 'Track B' || String(p.sector || '').startsWith('Track B:');
    });

    if (!trackBProjects.length) {
      trackBGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 42px 20px; background: var(--color-white); border-radius: var(--radius-xl); border: 1px dashed var(--color-light-gray);">
          <p style="color: var(--color-gray); margin-bottom: 0;">State Chapter Track B projects will appear here once uploaded on the Admin Portal.</p>
        </div>
      `;
    } else {
      trackBGrid.innerHTML = trackBProjects.map(p => buildTrackProjectCardHtml(p, true)).join('');
      if (typeof refreshIcons === 'function') {
        refreshIcons(trackBGrid);
      }
    }
  }
}

function openProjectDetailModal(projectId) {
  const modal = document.getElementById('projectDetailModal');
  if (!modal) return;

  const projects = getSiteProjects();
  let p = projects.find(item => item.id === projectId);

  // If not found in dynamic projects (e.g. from static sector cards or state cards), create a fallback representation
  if (!p) {
    if (projectId && projectId.startsWith('SECTOR-')) {
      const sectorNames = [
        'Education and Youth Capacity Development',
        'Health and Public Wellbeing',
        'Agriculture and Food Security',
        'ICT, Innovation and Digital Skills',
        'Governance and Civic Engagement',
        'Energy, Environment and Climate Resilience',
        'Industry, Entrepreneurship and Economic Empowerment'
      ];
      const sectorImages = [
        ['images/african-youth-civil-servants.jpg', 'images/gallery_national_summit.jpg'],
        ['images/project_healthcare.jpg'],
        ['images/project_agritech.jpg'],
        ['images/project_digital_office.jpg', 'images/gallery_digital_training.jpg'],
        ['images/project_governance.jpg'],
        ['images/gallery_digital_training.jpg'],
        ['images/gallery_state_inauguration.jpg']
      ];
      const idx = parseInt(projectId.replace('SECTOR-', ''), 10) || 0;
      const sTitle = sectorNames[idx] || 'National Priority Sector';
      p = {
        id: projectId,
        title: sTitle,
        sector: 'Track A • National Sector',
        leadMda: 'National Secretariat & Inter-Agency Task Force',
        status: 'active',
        statusLabel: 'Active Implementation',
        targetBeneficiaries: '36 States & FCT Youth Officers',
        budget: 'National Reform Framework',
        dateAdded: '2026',
        description: `National Thematic Track A Initiative advancing ${sTitle} across federal MDAs, state secretariats and local councils.`,
        images: sectorImages[idx] || ['images/project_digital_office.jpg']
      };
    } else if (projectId && projectId.startsWith('STATE-')) {
      const stateNames = [
        'FCT Abuja Chapter - Federal Archives Digital Indexing',
        'Lagos State Chapter - Citizens\' Service Experience Feedback Lab',
        'Kano State Chapter - LGA Records Modernization',
        'Rivers State Chapter - Coastal Environmental Sanitation Corps',
        'Enugu State Chapter - Rural Health Outreach Liaison',
        'Oyo State Chapter - Agro-Allied Civil Servants Cooperative'
      ];
      const stateImages = [
        ['images/project_digital_office.jpg', 'images/african-youth-civil-servants.jpg'],
        ['images/gallery_state_inauguration.jpg'],
        ['images/gallery_digital_training.jpg'],
        ['images/project_healthcare.jpg'],
        ['images/project_healthcare.jpg'],
        ['images/project_agritech.jpg']
      ];
      const idx = parseInt(projectId.replace('STATE-', ''), 10) - 1;
      const sTitle = stateNames[idx] || 'State Chapter Initiative';
      p = {
        id: projectId,
        title: sTitle,
        sector: 'Track B • State Chapter',
        leadMda: 'State Chapter Executive Committee',
        status: 'active',
        statusLabel: 'Active Implementation',
        targetBeneficiaries: 'State Civil Servants & Residents',
        budget: 'State Chapter Fund',
        dateAdded: '2026',
        description: `Locally scoped public sector initiative spearheaded by young civil servants in the state chapter to transform citizen service touchpoints.`,
        images: stateImages[idx] || ['images/project_digital_office.jpg']
      };
    } else {
      p = {
        id: projectId,
        title: 'National Civil Service Track Initiative',
        sector: 'Public Sector Modernization',
        leadMda: 'National Secretariat & Participating State Chapters',
        status: 'active',
        statusLabel: 'Active Implementation',
        targetBeneficiaries: 'Young Civil Servants Nationwide',
        budget: 'Federal / State Counterpart Funding',
        dateAdded: '2026',
        description: 'Nationwide collaborative initiative mobilizing young public servants across federal, state and LGA agencies to implement key structural reforms.',
        images: [
          'images/project_digital_office.jpg',
          'images/project_agritech.jpg',
          'images/project_healthcare.jpg',
          'images/project_governance.jpg'
        ]
      };
    }
  }

  // Set text fields
  const elHeading = document.getElementById('projectModalHeading');
  const elSector = document.getElementById('modalProjectSector');
  const elStatus = document.getElementById('modalProjectStatus');
  const elMda = document.getElementById('modalProjectMda');
  const elBeneficiaries = document.getElementById('modalProjectBeneficiaries');
  const elBudget = document.getElementById('modalProjectBudget');
  const elDate = document.getElementById('modalProjectDate');
  const elDesc = document.getElementById('modalProjectDesc');

  if (elHeading) elHeading.textContent = p.title;
  if (elSector) elSector.textContent = p.sector || 'Public Service';
  if (elStatus) {
    const isActive = p.status === 'active';
    elStatus.textContent = isActive ? '● Active Implementation' : (p.status === 'completed' ? '● Completed' : '● Planning & Review');
    elStatus.className = `project-card-interactive__status ${isActive ? 'active' : (p.status === 'completed' ? 'completed' : 'planning')}`;
  }
  if (elMda) elMda.textContent = p.leadMda || 'National Secretariat';
  if (elBeneficiaries) elBeneficiaries.textContent = p.targetBeneficiaries || 'Young Public Servants';
  if (elBudget) elBudget.textContent = p.budget || 'Government Allocation';
  if (elDate) elDate.textContent = p.dateAdded || 'September 2026';
  if (elDesc) elDesc.textContent = p.description || '';

  // Setup attached doc
  const attachedBox = document.getElementById('modalProjectAttachedBox');
  const docName = document.getElementById('modalProjectDocName');
  const docSize = document.getElementById('modalProjectDocSize');
  const btnDownloadDoc = document.getElementById('btnDownloadProjectCharter');

  if (attachedBox && btnDownloadDoc) {
    if (p.attachedDocName) {
      if (docName) docName.textContent = p.attachedDocName;
      if (docSize) docSize.textContent = `Official Project Charter • ${p.attachedDocSize || 'PDF'}`;
    } else {
      if (docName) docName.textContent = `Official ${p.title} Charter & Concept Note`;
      if (docSize) docSize.textContent = `National Secretariat Verified Document • PDF (2.8 MB)`;
    }

    btnDownloadDoc.onclick = () => {
      if (p.attachedDocData) {
        const a = document.createElement('a');
        a.href = p.attachedDocData;
        a.download = p.attachedDocName || 'project_charter.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        const text = `=====================================================\nNIGERIA CIVIL SERVICE YOUTHS' FORUM (NCSYF)\nProject Charter: ${p.title}\nSector: ${p.sector}\nLead MDA: ${p.leadMda}\nTarget: ${p.targetBeneficiaries}\nBudget: ${p.budget}\n=====================================================\n\n${p.description}\n\nOfficially chartered for nationwide implementation.`;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${p.title.replace(/[^a-zA-Z0-9]/g, '_')}_Charter.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      showToast(`Downloading: ${p.title} Charter`);
    };
  }

  // Setup Gallery
  activeGalleryImages = (p.images && Array.isArray(p.images) && p.images.length > 0)
    ? p.images.map(img => resolvePublicMediaUrl(img))
    : ['images/project_digital_office.jpg'];
  activeGalleryIndex = 0;

  renderGalleryView();

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function renderGalleryView() {
  const mainImg = document.getElementById('projectGalleryMainImg');
  const counter = document.getElementById('projectGalleryCounter');
  const thumbsContainer = document.getElementById('projectGalleryThumbs');
  const prevBtn = document.getElementById('btnGalleryPrev');
  const nextBtn = document.getElementById('btnGalleryNext');

  if (!activeGalleryImages.length) return;

  if (activeGalleryIndex < 0) activeGalleryIndex = activeGalleryImages.length - 1;
  if (activeGalleryIndex >= activeGalleryImages.length) activeGalleryIndex = 0;

  if (mainImg) {
    mainImg.style.opacity = '0.5';
    mainImg.onerror = function() {
      this.onerror = null;
      this.src = 'images/project_digital_office.jpg';
    };
    mainImg.src = resolvePublicMediaUrl(activeGalleryImages[activeGalleryIndex]);
    setTimeout(() => { mainImg.style.opacity = '1'; }, 100);
  }

  if (counter) {
    counter.textContent = `Photo ${activeGalleryIndex + 1} of ${activeGalleryImages.length}`;
  }

  if (prevBtn && nextBtn) {
    const showNav = activeGalleryImages.length > 1;
    prevBtn.style.display = showNav ? 'flex' : 'none';
    nextBtn.style.display = showNav ? 'flex' : 'none';
  }

  if (thumbsContainer) {
    if (activeGalleryImages.length <= 1) {
      thumbsContainer.style.display = 'none';
      thumbsContainer.innerHTML = '';
    } else {
      thumbsContainer.style.display = 'flex';
      thumbsContainer.innerHTML = activeGalleryImages.map((src, idx) => `
        <div class="project-thumb-item ${idx === activeGalleryIndex ? 'active' : ''}" data-thumb-index="${idx}">
          <img src="${resolvePublicMediaUrl(src)}" alt="Thumbnail ${idx + 1}" onerror="this.onerror=null;this.src='images/project_digital_office.jpg';">
        </div>
      `).join('');

      thumbsContainer.querySelectorAll('.project-thumb-item').forEach(thumb => {
        thumb.addEventListener('click', () => {
          activeGalleryIndex = parseInt(thumb.getAttribute('data-thumb-index'), 10);
          renderGalleryView();
        });
      });
    }
  }
}

function initProjectGalleryModal() {
  const modal = document.getElementById('projectDetailModal');
  const closeBtn = document.getElementById('btnCloseProjectModal');
  const prevBtn = document.getElementById('btnGalleryPrev');
  const nextBtn = document.getElementById('btnGalleryNext');

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    });
  }

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
      }
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGalleryIndex--;
      renderGalleryView();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGalleryIndex++;
      renderGalleryView();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!modal || !modal.classList.contains('active')) return;
    if (e.key === 'Escape') {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    } else if (e.key === 'ArrowLeft') {
      activeGalleryIndex--;
      renderGalleryView();
    } else if (e.key === 'ArrowRight') {
      activeGalleryIndex++;
      renderGalleryView();
    }
  });

  // Also bind to static sector cards on Track A
  document.querySelectorAll('#track-a .sector-card').forEach((card, idx) => {
    card.style.cursor = 'pointer';
    card.title = 'Click to view sector project dossier & photo gallery';
    card.addEventListener('click', () => {
      openProjectDetailModal('SECTOR-' + idx);
    });
  });

  // Also bind to static state project cards on Track B
  document.querySelectorAll('#track-b .card').forEach((card, idx) => {
    card.style.cursor = 'pointer';
    card.title = 'Click to view full project details & photo gallery';
    card.addEventListener('click', () => {
      openProjectDetailModal('STATE-' + (idx + 1));
    });
  });
}

// ==========================================================================
// DYNAMIC RESOURCES SYNCHRONIZATION ON PUBLIC E-LIBRARY
// ==========================================================================
const DEFAULT_SITE_RESOURCES = [
  {
    id: 'RES-001',
    title: 'Federal Public Service Rules (PSR) 2026 Youth Operational Handbook',
    category: 'Legal Framework & Bye-laws',
    publishingMda: 'Office of the Head of Civil Service of the Federation (OHCSF)',
    fileType: 'PDF',
    fileSize: '4.2 MB',
    downloads: 1420,
    description: 'Complete annotated guide to public service ethics, promotion guidelines, discipline, and career progression for young civil servants.',
    dateAdded: '2026-09-10'
  },
  {
    id: 'RES-002',
    title: 'NCSYF Constitution & National Bye-laws (Adopted 2026)',
    category: 'Constitution & Charter',
    publishingMda: 'Nigeria Civil Service Youths\' Forum Secretariat',
    fileType: 'PDF',
    fileSize: '2.8 MB',
    downloads: 2890,
    description: 'The foundational legal charter defining membership rights, NEC governance, State Chapter structures, and election guidelines.',
    dateAdded: '2026-09-12'
  },
  {
    id: 'RES-003',
    title: 'Civil Service AI Literacy & Data Protection (NDPA 2023) Guidelines',
    category: 'Policy Brief & Circular',
    publishingMda: 'Nigeria Data Protection Commission (NDPC) & NITDA',
    fileType: 'PDF',
    fileSize: '1.9 MB',
    downloads: 980,
    description: 'Standards and technical guidance for processing government records in compliance with the Nigeria Data Protection Act 2023.',
    dateAdded: '2026-09-25'
  },
  {
    id: 'RES-004',
    title: 'Monitoring & Evaluation (M&E) Framework for Youth Civil Service Projects',
    category: 'Training Manual & Toolkit',
    publishingMda: 'National Planning Commission / FMF',
    fileType: 'DOCX',
    fileSize: '1.1 MB',
    downloads: 650,
    description: 'Step-by-step toolkit with KPI scorecards, reporting templates, and audit benchmarks for MDA project coordinators.',
    dateAdded: '2026-10-02'
  }
];

function getSiteResources() {
  const data = localStorage.getItem('ncsyf_admin_resources');
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {}
  }
  return DEFAULT_SITE_RESOURCES;
}

function initDynamicResources() {
  const grid = document.getElementById('dynamicResourcesGrid');
  if (!grid) return;

  try {
    const resources = getSiteResources();
    if (!Array.isArray(resources) || !resources.length) return;

    grid.innerHTML = resources.map(r => {
      const hasImages = r.images && Array.isArray(r.images) && r.images.length > 0;
      const fileType = (r.fileType || 'PDF').toUpperCase();
      const fileSize = r.fileSize || '2 MB';

      let iconColor = '#DC2626';
      if (['XLS', 'XLSX'].includes(fileType)) iconColor = '#15803D';
      else if (['DOC', 'DOCX'].includes(fileType)) iconColor = '#2563EB';
      else if (['PPT', 'PPTX'].includes(fileType)) iconColor = '#D97706';

      return `
        <div class="card card--bordered resource-card-modern" style="background: var(--color-white);">
          <div style="display: flex; gap: var(--space-lg); align-items: flex-start;">
            <div style="color: ${iconColor}; flex-shrink: 0;">
              ${typeof getIconSvg === 'function' ? getIconSvg('file-text', { size: 32 }) : '📄'}
            </div>
            <div style="flex: 1;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: var(--fs-xs); font-weight: 800; color: var(--color-primary); text-transform: uppercase;">
                  ${r.category || 'Publication'} • ${fileType}
                </span>
                ${hasImages ? `
                  <span style="font-size: var(--fs-xs); color: var(--color-accent-dark); font-weight: 700;">
                    📷 ${r.images.length} photo${r.images.length === 1 ? '' : 's'}
                  </span>
                ` : ''}
              </div>
              <h3 style="font-size: var(--fs-lg); color: var(--color-dark); margin: 4px 0 var(--space-sm);">
                ${r.title}
              </h3>
              <p style="font-size: var(--fs-sm); color: var(--color-dark-gray); line-height: 1.7; margin-bottom: var(--space-xs);">
                ${r.description || 'Official publication issued by the Nigeria Civil Service Youths\' Forum.'}
              </p>
              <div style="font-size: var(--fs-xs); color: var(--color-gray); margin-bottom: var(--space-sm);">
                Authority: <strong>${r.publishingMda || 'National Secretariat'}</strong> • Downloads: ${r.downloads || 0}
              </div>
              <button type="button" class="btn btn--primary btn--sm" onclick="downloadPublicResource('${r.id}')">
                ${typeof getIconSvg === 'function' ? getIconSvg('download', { size: 14 }) : '⬇️'}
                <span>Download ${fileType} (${fileSize})</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (typeof refreshIcons === 'function') {
      refreshIcons(grid);
    }
  } catch (e) {
    console.warn('Error rendering dynamic resources:', e);
  }
}

window.downloadPublicResource = function(resourceId) {
  // Increment download count in Supabase Cloud database and local store
  if (window.NCSYF_DB && window.NCSYF_DB.resources && typeof window.NCSYF_DB.resources.incrementDownloads === 'function') {
    window.NCSYF_DB.resources.incrementDownloads(resourceId).catch(() => {});
  }

  const data = localStorage.getItem('ncsyf_admin_resources');
  if (!data) {
    showToast('Downloading document...');
    return;
  }
  try {
    const resources = JSON.parse(data);
    const r = resources.find(item => item.id === resourceId);
    if (!r) {
      showToast('Downloading document...');
      return;
    }

    r.downloads = (r.downloads || 0) + 1;
    localStorage.setItem('ncsyf_admin_resources', JSON.stringify(resources));

    if (r.fileData) {
      const a = document.createElement('a');
      a.href = r.fileData;
      a.download = r.fileName || `${r.title.replace(/[^a-zA-Z0-9]/g, '_')}.${(r.fileType || 'pdf').toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      const text = `=====================================================\nNIGERIA CIVIL SERVICE YOUTHS' FORUM (NCSYF)\nOfficial Document: ${r.title}\nCategory: ${r.category}\nAuthority: ${r.publishingMda}\nFormat: ${r.fileType || 'PDF'}\n=====================================================\n\n${r.description}\n\nDocument verified pursuant to official Civil Service guidelines.`;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${r.title.replace(/[^a-zA-Z0-9]/g, '_')}.${(r.fileType || 'pdf').toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    showToast(`Downloading: ${r.title}`);
  } catch (e) {
    showToast('Downloading document...');
  }
};

// ==========================================================================
// DYNAMIC MEDIA GALLERY & PHOTO STREAM SYNCHRONIZATION (resources.html#media)
// ==========================================================================
const DEFAULT_SITE_GALLERY = [
  {
    id: 'GAL-001',
    title: 'National Public Service Innovation Summit 2026',
    category: 'Summits & Conferences',
    location: 'International Conference Centre, Abuja FCT',
    date: '2026-09-18',
    description: 'High-level federal assembly gathering 1,500+ young civil servants from all 36 States and FCT to formulate digital service delivery roadmaps and paperless workflows.',
    images: [
      'images/gallery_national_summit.jpg',
      'images/african-youth-civil-servants.jpg',
      'images/project_digital_office.jpg'
    ],
    dateAdded: '2026-09-18'
  },
  {
    id: 'GAL-002',
    title: 'State Chapter Official Leadership Inauguration & Induction',
    category: 'State Chapter Invocations',
    location: 'Public Service Staff Hall, Lagos & FCT Secretariat',
    date: '2026-09-22',
    description: 'Formal swearing-in ceremony for newly appointed State Chapter Executive Committees and zonal youth coordinators driving Track B public service modernization.',
    images: [
      'images/gallery_state_inauguration.jpg',
      'images/project_governance.jpg'
    ],
    dateAdded: '2026-09-22'
  },
  {
    id: 'GAL-003',
    title: 'Civil Service E-Governance & Artificial Intelligence Workshop',
    category: 'Training & Workshops',
    location: 'Digital Transformation Academy, Area 1, Garki, Abuja',
    date: '2026-09-29',
    description: 'Hands-on practical training equipping desk officers with AI productivity tools, secure data pipelines, and electronic document routing techniques.',
    images: [
      'images/gallery_digital_training.jpg',
      'images/project_agritech.jpg'
    ],
    dateAdded: '2026-09-29'
  },
  {
    id: 'GAL-004',
    title: 'Primary Healthcare Community Outreach & Health Mission',
    category: 'Community Outreach',
    location: 'Kano State Chapter & FCT Area Councils',
    date: '2026-10-04',
    description: 'Youth civil servants in public health cadres conducting grassroots health assessments, immunization logistic verification, and medical supply audits.',
    images: [
      'images/project_healthcare.jpg',
      'images/african-youth-civil-servants.jpg'
    ],
    dateAdded: '2026-10-04'
  }
];

function getSiteGallery() {
  const data = localStorage.getItem('ncsyf_admin_gallery');
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {}
  }
  return DEFAULT_SITE_GALLERY;
}

let activeMediaGalleryAlbum = null;
let activeMediaGalleryIndex = 0;

function initDynamicMediaGallery() {
  const grid = document.getElementById('dynamicMediaGalleryGrid');
  if (!grid) return;

  const albums = getSiteGallery();
  let currentFilter = 'all';

  function renderGalleryCards() {
    const filtered = currentFilter === 'all'
      ? albums
      : albums.filter(a => (a.category || '').toLowerCase() === currentFilter.toLowerCase());

    if (!filtered.length) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; background: var(--color-white); border-radius: var(--radius-xl); border: 1px dashed var(--color-light-gray);">
          <div style="font-size: 2.4rem; margin-bottom: 12px; color: var(--color-gray);">${typeof getIconSvg === 'function' ? getIconSvg('image', { size: 40 }) : '📷'}</div>
          <h4 style="font-size: var(--fs-lg); color: var(--color-dark); margin-bottom: 6px;">No Photo Albums in this Category</h4>
          <p style="font-size: var(--fs-sm); color: var(--color-gray); margin-bottom: 0;">Upload new event pictures from the Admin Dashboard to feature them here.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(album => {
      const images = (album.images && Array.isArray(album.images) && album.images.length > 0)
        ? album.images
        : ['images/gallery_national_summit.jpg'];
      const cover = images[0];
      const count = images.length;

      return `
        <div class="media-album-card" data-album-id="${album.id}">
          <div class="media-album-card__cover">
            <img src="${cover}" alt="${album.title}" loading="lazy">
            <span class="media-album-card__badge-cat">${album.category || 'Event'}</span>
            <span class="media-album-card__badge-count">
              ${typeof getIconSvg === 'function' ? getIconSvg('camera', { size: 13 }) : '📷'}
              <span>${count} photo${count === 1 ? '' : 's'}</span>
            </span>
          </div>
          <div class="media-album-card__body">
            <h3 class="media-album-card__title">${album.title}</h3>
            <div class="media-album-card__meta">
              <span>
                ${typeof getIconSvg === 'function' ? getIconSvg('calendar', { size: 13 }) : '📅'}
                ${album.date || album.dateAdded || '2026'}
              </span>
              <span>
                ${typeof getIconSvg === 'function' ? getIconSvg('map-pin', { size: 13 }) : '📍'}
                ${album.location || 'Nigeria'}
              </span>
            </div>
            <p class="media-album-card__desc">${album.description || 'Public service forum event documentation.'}</p>
            <div class="media-album-card__btn">
              <span>View ${count} Photos &amp; Highlights</span>
              ${typeof getIconSvg === 'function' ? getIconSvg('arrow-right', { size: 14 }) : '→'}
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Attach click events to cards
    grid.querySelectorAll('.media-album-card').forEach(card => {
      card.addEventListener('click', () => {
        const albumId = card.getAttribute('data-album-id');
        openMediaGalleryModal(albumId);
      });
    });

    if (typeof refreshIcons === 'function') {
      refreshIcons(grid);
    }
  }

  // Filter pills
  const filterPills = document.querySelectorAll('#mediaGalleryFilterBar .media-filter-pill');
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.getAttribute('data-gallery-filter') || 'all';
      renderGalleryCards();
    });
  });

  renderGalleryCards();
  initMediaGalleryModalEvents();
}

function openMediaGalleryModal(albumId) {
  const modal = document.getElementById('mediaGalleryModal');
  if (!modal) return;

  const albums = getSiteGallery();
  activeMediaGalleryAlbum = albums.find(a => a.id === albumId) || albums[0];
  if (!activeMediaGalleryAlbum) return;

  activeMediaGalleryIndex = 0;

  // Set modal texts
  const titleEl = document.getElementById('mediaGalleryModalTitle');
  const catEl = document.getElementById('mediaGalleryModalCategory');
  const dateEl = document.getElementById('mediaGalleryModalDate');
  const locEl = document.getElementById('mediaGalleryModalLocation');
  const catMetaEl = document.getElementById('mediaGalleryModalCatMeta');
  const countMetaEl = document.getElementById('mediaGalleryModalCount');
  const descEl = document.getElementById('mediaGalleryModalDesc');

  if (titleEl) titleEl.textContent = activeMediaGalleryAlbum.title;
  if (catEl) catEl.textContent = activeMediaGalleryAlbum.category || 'Event';
  if (dateEl) {
    dateEl.innerHTML = `${typeof getIconSvg === 'function' ? getIconSvg('calendar', { size: 14 }) : '📅'} ${activeMediaGalleryAlbum.date || activeMediaGalleryAlbum.dateAdded || '2026'}`;
  }
  if (locEl) {
    locEl.innerHTML = `${typeof getIconSvg === 'function' ? getIconSvg('map-pin', { size: 14 }) : '📍'} ${activeMediaGalleryAlbum.location || 'Federal Republic of Nigeria'}`;
  }
  if (catMetaEl) {
    catMetaEl.innerHTML = `${typeof getIconSvg === 'function' ? getIconSvg('tag', { size: 14 }) : '🏷️'} ${activeMediaGalleryAlbum.category || 'General'}`;
  }
  const images = (activeMediaGalleryAlbum.images && Array.isArray(activeMediaGalleryAlbum.images) && activeMediaGalleryAlbum.images.length > 0)
    ? activeMediaGalleryAlbum.images
    : ['images/gallery_national_summit.jpg'];
  if (countMetaEl) {
    countMetaEl.innerHTML = `${typeof getIconSvg === 'function' ? getIconSvg('camera', { size: 14 }) : '📷'} ${images.length} High-Resolution Photograph${images.length === 1 ? '' : 's'}`;
  }
  if (descEl) descEl.textContent = activeMediaGalleryAlbum.description || '';

  renderMediaGalleryView();

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';

  if (typeof refreshIcons === 'function') {
    refreshIcons(modal);
  }
}

function renderMediaGalleryView() {
  if (!activeMediaGalleryAlbum) return;

  const images = (activeMediaGalleryAlbum.images && Array.isArray(activeMediaGalleryAlbum.images) && activeMediaGalleryAlbum.images.length > 0)
    ? activeMediaGalleryAlbum.images
    : ['images/gallery_national_summit.jpg'];

  if (activeMediaGalleryIndex < 0) activeMediaGalleryIndex = images.length - 1;
  if (activeMediaGalleryIndex >= images.length) activeMediaGalleryIndex = 0;

  const mainImg = document.getElementById('mediaGalleryMainImg');
  const counter = document.getElementById('mediaGalleryCounter');
  const thumbsContainer = document.getElementById('mediaGalleryThumbs');
  const prevBtn = document.getElementById('btnMediaGalleryPrev');
  const nextBtn = document.getElementById('btnMediaGalleryNext');

  if (mainImg) {
    mainImg.style.opacity = '0.5';
    mainImg.src = images[activeMediaGalleryIndex];
    setTimeout(() => { mainImg.style.opacity = '1'; }, 100);
  }

  if (counter) {
    counter.textContent = `Photo ${activeMediaGalleryIndex + 1} of ${images.length}`;
  }

  if (prevBtn && nextBtn) {
    const showNav = images.length > 1;
    prevBtn.style.display = showNav ? 'flex' : 'none';
    nextBtn.style.display = showNav ? 'flex' : 'none';
  }

  if (thumbsContainer) {
    if (images.length <= 1) {
      thumbsContainer.style.display = 'none';
      thumbsContainer.innerHTML = '';
    } else {
      thumbsContainer.style.display = 'flex';
      thumbsContainer.innerHTML = images.map((src, idx) => `
        <div class="project-thumb-item ${idx === activeMediaGalleryIndex ? 'active' : ''}" data-thumb-index="${idx}">
          <img src="${src}" alt="Thumb ${idx + 1}">
        </div>
      `).join('');

      thumbsContainer.querySelectorAll('.project-thumb-item').forEach(thumb => {
        thumb.addEventListener('click', () => {
          activeMediaGalleryIndex = parseInt(thumb.getAttribute('data-thumb-index'), 10);
          renderMediaGalleryView();
        });
      });
    }
  }
}

function initMediaGalleryModalEvents() {
  const modal = document.getElementById('mediaGalleryModal');
  const closeBtn = document.getElementById('btnCloseMediaGalleryModal');
  const prevBtn = document.getElementById('btnMediaGalleryPrev');
  const nextBtn = document.getElementById('btnMediaGalleryNext');

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    });
  }

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
      }
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeMediaGalleryIndex--;
      renderMediaGalleryView();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeMediaGalleryIndex++;
      renderMediaGalleryView();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!modal || !modal.classList.contains('active')) return;
    if (e.key === 'Escape') {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    } else if (e.key === 'ArrowLeft') {
      activeMediaGalleryIndex--;
      renderMediaGalleryView();
    } else if (e.key === 'ArrowRight') {
      activeMediaGalleryIndex++;
      renderMediaGalleryView();
    }
  });
}

// ==========================================================================
// Global Shared Authentication State & Navigation Controller
// ==========================================================================

function escapeAuthHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function updateNavbarAuthState() {
  const ctaContainers = document.querySelectorAll('.navbar__cta');
  if (!ctaContainers.length) return;

  let session = null;
  let profile = null;

  if (window.NCSYF_AUTH) {
    try {
      session = await window.NCSYF_AUTH.getSession();
      if (session && (session.user || session.userId)) {
        profile = await window.NCSYF_AUTH.getCurrentProfile();
      }
    } catch (e) {
      console.warn('Could not retrieve auth session for navbar:', e);
    }
  }

  ctaContainers.forEach(container => {
    if (session && (session.user || session.userId)) {
      const user = session.user || session;
      const firstName = (profile && profile.firstName) ? profile.firstName : (user.email ? user.email.split('@')[0] : 'Member');
      const lastName = (profile && profile.lastName) ? profile.lastName : '';
      const fullName = `${firstName} ${lastName}`.trim();
      const initials = ((firstName[0] || '') + (lastName[0] || '')).toUpperCase() || 'M';
      const memberId = (profile && (profile.memberId || profile.id)) ? (profile.memberId || profile.id) : (user.email || 'NCSYF Member');
      const status = (profile && profile.status) ? profile.status.toLowerCase() : 'pending';
      const statusLabels = {
        verified: 'Verified',
        pending: 'Pending',
        disapproved: 'Disapproved'
      };
      const statusLabel = statusLabels[status] || 'Member';
      const mda = (profile && (profile.mda || profile.stateChapter)) ? (profile.mda || profile.stateChapter) : 'Civil Service Member';

      container.innerHTML = `
        <div class="navbar__user-menu">
          <button class="nav-user-btn" type="button" aria-expanded="false" aria-label="Member Account Menu" id="navUserMenuBtn">
            <div class="nav-user-avatar">${escapeAuthHtml(initials)}</div>
            <div class="nav-user-info">
              <span class="nav-user-name">${escapeAuthHtml(firstName)}</span>
              <span class="nav-user-status status-${escapeAuthHtml(status)}">${escapeAuthHtml(statusLabel)}</span>
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="nav-user-chevron">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <div class="nav-user-dropdown" id="navUserDropdown">
            <div class="dropdown-header">
              <span class="dropdown-member-id">${escapeAuthHtml(memberId)}</span>
              <div class="dropdown-mda">${escapeAuthHtml(mda)}</div>
            </div>
            <a href="dashboard.html" class="nav-dropdown-item">
              <i data-lucide="layout-dashboard"></i>
              <span>My Member Dashboard</span>
            </a>
            <a href="resources.html" class="nav-dropdown-item">
              <i data-lucide="file-text"></i>
              <span>Resource Hub</span>
            </a>
            <div class="dropdown-divider"></div>
            <button class="nav-dropdown-item text-danger" id="navSignOutBtn" type="button">
              <i data-lucide="log-out"></i>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      `;

      const menuBtn = container.querySelector('#navUserMenuBtn');
      const dropdown = container.querySelector('#navUserDropdown');
      const signOutBtn = container.querySelector('#navSignOutBtn');

      if (menuBtn && dropdown) {
        menuBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = dropdown.classList.contains('open');
          document.querySelectorAll('.nav-user-dropdown.open').forEach(d => {
            if (d !== dropdown) d.classList.remove('open');
          });
          dropdown.classList.toggle('open', !isOpen);
          menuBtn.classList.toggle('active', !isOpen);
          menuBtn.setAttribute('aria-expanded', String(!isOpen));
        });
      }

      if (signOutBtn) {
        signOutBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            if (window.NCSYF_AUTH) {
              await window.NCSYF_AUTH.signOut();
            }
            showToast('You have been signed out safely.', 'info');
            await updateNavbarAuthState();
            if (window.location.pathname.endsWith('dashboard.html')) {
              window.location.href = 'signin.html';
            }
          } catch (err) {
            console.error('Sign out error:', err);
            showToast('Error signing out. Please try again.', 'error');
          }
        });
      }
    } else {
      container.innerHTML = `
        <button class="btn btn--green-gradient btn--sm" data-open-signin type="button">
          <span>Member Portal</span>
        </button>
      `;

      const signInBtn = container.querySelector('[data-open-signin]');
      if (signInBtn) {
        signInBtn.addEventListener('click', (e) => {
          e.preventDefault();
          const modal = document.getElementById('signInModal');
          if (modal) {
            modal.classList.add('open');
            document.body.style.overflow = 'hidden';
            const firstInput = modal.querySelector('input');
            if (firstInput) setTimeout(() => firstInput.focus(), 100);
          } else {
            window.location.href = 'signin.html';
          }
        });
      }
    }
  });

  const footerSigninBtns = document.querySelectorAll('.footer [data-open-signin]');
  footerSigninBtns.forEach(btn => {
    if (session && session.user) {
      btn.textContent = 'Go to Member Dashboard';
      btn.onclick = () => { window.location.href = 'dashboard.html'; };
    } else {
      btn.textContent = 'Sign In to Portal';
      btn.onclick = (e) => {
        e.preventDefault();
        const modal = document.getElementById('signInModal');
        if (modal) {
          modal.classList.add('open');
          document.body.style.overflow = 'hidden';
        } else {
          window.location.href = 'signin.html';
        }
      };
    }
  });

  if (typeof refreshIcons === 'function') {
    refreshIcons();
  }
}

function initMemberAuthSystem() {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.navbar__user-menu')) {
      document.querySelectorAll('.nav-user-dropdown.open').forEach(dropdown => {
        dropdown.classList.remove('open');
        const btn = dropdown.parentElement.querySelector('.nav-user-btn');
        if (btn) {
          btn.classList.remove('active');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    }
  });

  window.addEventListener('ncsyf:auth-change', () => {
    updateNavbarAuthState();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'ncsyf_auth_session' || e.key === 'ncsyf_registered_members') {
      updateNavbarAuthState();
    }
  });

  updateNavbarAuthState();
}

// Synchronize public site content (projects, publications, gallery, governance) directly with Supabase Cloud
async function syncPublicContentFromSupabaseCloud() {
  if (!window.NCSYF_DB) return;

  try {
    // 1. Projects
    if (window.NCSYF_DB.projects && typeof window.NCSYF_DB.projects.getAll === 'function') {
      window.NCSYF_DB.projects.getAll().then(cloudProjects => {
        if (Array.isArray(cloudProjects) && cloudProjects.length > 0) {
          if (document.getElementById('trackASectorsGrid') || document.getElementById('trackBProjectsGrid')) {
            initDynamicProjects();
          }
        }
      }).catch(() => {});
    }

    // 2. Resources / Circulars
    if (window.NCSYF_DB.resources && typeof window.NCSYF_DB.resources.getAll === 'function') {
      window.NCSYF_DB.resources.getAll().then(cloudResources => {
        if (Array.isArray(cloudResources) && cloudResources.length > 0) {
          const grid = document.getElementById('dynamicResourcesGrid');
          if (grid) initDynamicResources();
        }
      }).catch(() => {});
    }

    // 3. Media Gallery & Photos
    if (window.NCSYF_DB.gallery && typeof window.NCSYF_DB.gallery.getAll === 'function') {
      window.NCSYF_DB.gallery.getAll().then(cloudGallery => {
        if (Array.isArray(cloudGallery) && cloudGallery.length > 0) {
          const grid = document.getElementById('dynamicMediaGalleryGrid');
          if (grid) initDynamicMediaGallery();
        }
      }).catch(() => {});
    }

    // 4. Governance & 37 State Chapters
    if (window.NCSYF_DB.governance && typeof window.NCSYF_DB.governance.get === 'function') {
      window.NCSYF_DB.governance.get().then(cloudGov => {
        if (cloudGov && typeof window.initPublicGovernance === 'function') {
          window.initPublicGovernance();
        }
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('Public cloud content sync notice:', err);
  }
}


document.addEventListener('DOMContentLoaded', () => {
  const PASS_SCORE = 85;
  const slideElements = Array.from(document.querySelectorAll('.slide'));
  const infoSlides = slideElements.filter(slide => slide.dataset.type === 'info');
  const testSlide = slideElements.find(slide => slide.dataset.type === 'test');
  const totalSlides = slideElements.length;
  const testTotal = testSlide ? Number(testSlide.dataset.points) : 0;
  const testIndex = testSlide ? slideElements.indexOf(testSlide) : -1;

  const state = {
    currentIndex: 0,
    completedSlides: new Set(),
    testScore: 0,
    testCompleted: false,
    terminated: false
  };

  const hasAPI = window.scorm_api && typeof window.scorm_api.Initialize === 'function';
  const learnerNameEl = document.getElementById('learner-name');

  if (hasAPI) {
    window.scorm_api.Initialize('');
    const name = window.scorm_api.GetValue('cmi.learner_name') || 'Слушатель';
    learnerNameEl.textContent = name;
  }

  const nav = document.getElementById('slide-nav');
  if (nav) {
    slideElements.forEach((slide, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-btn';
      btn.textContent = index + 1;
      btn.addEventListener('click', () => showSlide(index));
      nav.appendChild(btn);
    });
  }

  const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
  const prevBtn = document.getElementById('prev-slide');
  const nextBtn = document.getElementById('next-slide');
  const finishBtn = document.getElementById('finish-attempt');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');

  const scoreSlidesEl = document.getElementById('score-slides');
  const scoreSlidesTotalEl = document.getElementById('score-slides-total');
  const scoreTestEl = document.getElementById('score-test');
  const scoreTestTotalEl = document.getElementById('score-test-total');
  const scoreTotalEl = document.getElementById('score-total');
  const scoreStatusEl = document.getElementById('score-status');

  const infoTotal = infoSlides.reduce((sum, slide) => sum + Number(slide.dataset.points), 0);
  if (scoreSlidesTotalEl) scoreSlidesTotalEl.textContent = infoTotal;
  if (scoreTestTotalEl) scoreTestTotalEl.textContent = testTotal;

  const completeButtons = Array.from(document.querySelectorAll('[data-complete]'));
  completeButtons.forEach(button => {
    button.addEventListener('click', () => {
      const slide = button.closest('.slide');
      if (!slide) return;
      const slideIndex = slideElements.indexOf(slide);
      if (slideIndex === -1) return;
      if (!state.completedSlides.has(slideIndex)) {
        state.completedSlides.add(slideIndex);
        button.disabled = true;
        button.textContent = 'Слайд засчитан';
        slide.classList.add('done');
      }
      
      updateScores();
      updateNav();
    });
  });

  const quizButton = document.getElementById('check-quiz');
  const quizResult = document.getElementById('quiz-result');
  const quizQuestions = Array.from(document.querySelectorAll('[data-question]'));

  if (quizButton && quizResult) {
    quizButton.addEventListener('click', () => {
      let score = 0;
      let allAnswered = true;
      quizQuestions.forEach(question => {
        const points = Number(question.dataset.points) || 1;
        const result = evaluateQuestion(question);
        question.classList.remove('correct', 'wrong');
        if (result.hasSelection) {
          question.classList.add(result.isCorrect ? 'correct' : 'wrong');
          if (result.isCorrect) {
            score += points;
          }
        } else {
          allAnswered = false;
        }
      });
      
      if (!allAnswered) {
        quizResult.textContent = 'Пожалуйста, ответьте на все вопросы.';
        quizResult.style.color = 'var(--warning)';
        return;
      }
      
      state.testScore = score;
      state.testCompleted = true;
      
      const percentage = Math.round((score / testTotal) * 100);
      quizResult.textContent = `Результат теста: ${score} из ${testTotal} (${percentage}%)`;
      quizResult.style.color = percentage >= 80 ? 'var(--success)' : 'var(--danger)';
      quizButton.disabled = true;
      
      updateScores();
      updateNav();
      
      quizResult.scrollIntoView({ behavior: 'smooth' });
    });
  }

  // Navigation event listeners
  if (prevBtn) prevBtn.addEventListener('click', () => showSlide(state.currentIndex - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => showSlide(state.currentIndex + 1));
  
  const finishBtnModal = document.getElementById('finish-btn');
  if (finishBtnModal) {
    finishBtnModal.addEventListener('click', () => {
      document.getElementById('finish-modal')?.classList.add('active');
    });
  }

  document.getElementById('confirm-finish')?.addEventListener('click', () => {
    finishAttempt();
    document.getElementById('finish-modal')?.classList.remove('active');
  });

  document.getElementById('cancel-finish')?.addEventListener('click', () => {
    document.getElementById('finish-modal')?.classList.remove('active');
  });

  // Initialize modal for finish attempt
  const finishModal = document.getElementById('finish-modal');
  const confirmFinishBtn = document.getElementById('confirm-finish');
  const cancelFinishBtn = document.getElementById('cancel-finish');
  
  if (finishBtn && finishModal && confirmFinishBtn && cancelFinishBtn) {
    // Open modal when finish button is clicked
    finishBtn.addEventListener('click', () => {
      finishModal.classList.add('active');
    });
    
    // Handle confirm finish
    confirmFinishBtn.addEventListener('click', () => {
      finishAttempt();
      finishModal.classList.remove('active');
    });
    
    // Handle cancel
    cancelFinishBtn.addEventListener('click', () => {
      finishModal.classList.remove('active');
    });
    
    // Close modal when clicking outside
    finishModal.addEventListener('click', (e) => {
      if (e.target === finishModal) {
        finishModal.classList.remove('active');
      }
    });
  }

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      showSlide(state.currentIndex - 1);
    } else if (e.key === 'ArrowRight') {
      showSlide(state.currentIndex + 1);
    } else if (e.key === 'Escape' && finishModal) {
      finishModal.classList.remove('active');
    }
  });

  function evaluateQuestion(question) {
    const correctAnswer = question.dataset.correct || '';
    const isMultiple = question.dataset.type === 'multi';
    
    if (isMultiple) {
      const correctAnswers = correctAnswer.split(';').filter(Boolean);
      const selectedInputs = Array.from(question.querySelectorAll('input[type="checkbox"]:checked'));
      const selectedValues = selectedInputs.map(input => input.value);
      
      const hasSelection = selectedValues.length > 0;
      const isCorrect = hasSelection && 
                       correctAnswers.length === selectedValues.length &&
                       correctAnswers.every(val => selectedValues.includes(val));
      
      return { isCorrect, hasSelection };
    } else {
      const selected = question.querySelector('input[type="radio"]:checked');
      const hasSelection = Boolean(selected);
      const isCorrect = hasSelection && selected.value === correctAnswer;
      return { isCorrect, hasSelection };
    }
  }

  function showSlide(index) {
    if (index < 0 || index >= slideElements.length) {
      return;
    }
    slideElements[state.currentIndex].classList.remove('active');
    state.currentIndex = index;
    slideElements[state.currentIndex].classList.add('active');
    updateProgress();
    updateNav();
    updateScormLocation();
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateProgress() {
    if (!progressFill || !progressText) return;
    
    const percent = ((state.currentIndex + 1) / totalSlides) * 100;
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `Слайд ${state.currentIndex + 1} из ${totalSlides}`;
  }

  function updateNav() {
    if (!navButtons.length) return;
    
    // Update active state
    navButtons.forEach((btn, index) => {
      btn.classList.toggle('active', index === state.currentIndex);
      
      // Mark completed slides
      const isCompleted = state.completedSlides.has(index) || 
                         (index === testIndex && state.testCompleted);
      btn.classList.toggle('done', isCompleted);
    });
    
    // Update button states
    if (prevBtn) prevBtn.disabled = state.currentIndex === 0;
    if (nextBtn) {
      nextBtn.disabled = state.currentIndex === slideElements.length - 1;
      nextBtn.textContent = state.currentIndex === slideElements.length - 1 ? 'Завершить' : 'Далее';
    }
  }

  function getSlidesScore() {
    return infoSlides.reduce((total, slide) => {
      const index = slideElements.indexOf(slide);
      return state.completedSlides.has(index) ? 
             total + Number(slide.dataset.points) : 
             total;
    }, 0);
  }

  function updateScores() {
    const slideScore = getSlidesScore();
    const totalScore = slideScore + state.testScore;
    if (scoreSlidesEl) scoreSlidesEl.textContent = slideScore;
    if (scoreTestEl) scoreTestEl.textContent = state.testScore;
    if (scoreTotalEl) scoreTotalEl.textContent = totalScore;

    if (scoreStatusEl) {
      if (totalScore >= PASS_SCORE) {
        scoreStatusEl.textContent = 'зачет';
        scoreStatusEl.style.color = 'var(--success)';
      } else {
        const missing = PASS_SCORE - totalScore;
        scoreStatusEl.textContent = `нужно еще ${missing}`;
        scoreStatusEl.style.color = 'var(--warning)';
      }
    }

    updateScormScore(totalScore);
  }

  function updateScormScore(totalScore) {
    if (!hasAPI || state.terminated) {
      return;
    }
    const allInfoDone = infoSlides.every((_, i) => state.completedSlides.has(i));
    const completed = allInfoDone && state.testCompleted;
    const success = completed ? (totalScore >= PASS_SCORE ? 'passed' : 'failed') : 'unknown';

    window.scorm_api.SetValue('cmi.score.raw', String(totalScore));
    window.scorm_api.SetValue('cmi.score.min', '0');
    window.scorm_api.SetValue('cmi.score.max', '100');
    window.scorm_api.SetValue('cmi.score.scaled', (totalScore / 100).toFixed(2));
    window.scorm_api.SetValue('cmi.completion_status', completed ? 'completed' : 'incomplete');
    window.scorm_api.SetValue('cmi.success_status', success);
    if (typeof window.scorm_api.Commit === 'function') {
      window.scorm_api.Commit('');
    }
  }

  function updateScormLocation() {
    if (!hasAPI || state.terminated) return;
    
    try {
      window.scorm_api.SetValue('cmi.location', String(state.currentIndex + 1));
    } catch (e) {
      console.error('Error updating SCORM location:', e);
    }

    updateScores();
  }

  function finishAttempt() {
    updateScores();
    
    if (hasAPI && !state.terminated) {
      try {
        window.scorm_api.Terminate('');
        state.terminated = true;
        
        // Disable finish button
        const finishButton = document.getElementById('finish-btn');
        if (finishButton) {
          finishButton.disabled = true;
          finishButton.textContent = 'Попытка завершена';
        }

        const quizButton = document.getElementById('check-quiz');
        if (quizButton) {
          quizButton.disabled = true;
        }
        
        // Show completion message
        alert('Попытка завершена. Результаты сохранены.');
      } catch (e) {
        console.error('Error finishing SCORM attempt:', e);
        alert('Произошла ошибка при завершении попытки. Пожалуйста, сообщите администратору.');
      }
    } else {
      const finishButton = document.getElementById('finish-btn');
      if (finishButton) {
        finishButton.disabled = true;
        finishButton.textContent = 'Попытка завершена';
        alert('Режим предпросмотра: результаты не будут сохранены.');
      }
    }
  }

  // Initialize the course
  function init() {
    // Check for saved state in localStorage for preview mode
    if (!hasAPI) {
      const savedState = localStorage.getItem('courseState');
      if (savedState) {
        try {
          const parsed = JSON.parse(savedState);
          state.completedSlides = new Set(parsed.completedSlides || []);
          state.testScore = parsed.testScore || 0;
          state.testCompleted = parsed.testCompleted || false;
          
          // Update UI to reflect saved state
          updateScores();
          updateNav();
          
          // Mark completed slides
          infoSlides.forEach((slide, index) => {
            if (state.completedSlides.has(index)) {
              slide.classList.add('done');
              const btn = slide.querySelector('[data-complete]');
              if (btn) {
                btn.disabled = true;
                btn.textContent = 'Слайд засчитан';
              }
            }
          });
          
          // Mark test as completed if needed
          if (state.testCompleted && testSlide) {
            const testIndex = slideElements.indexOf(testSlide);
            if (testIndex !== -1) {
              state.completedSlides.add(testIndex);
            }
          }
        } catch (e) {
          console.error('Error loading saved state:', e);
        }
      }
    }
    
    // Show first slide
    showSlide(0);
    updateScores();
    
    // Save state on unload for preview mode
    if (!hasAPI) {
      window.addEventListener('beforeunload', () => {
        const stateToSave = {
          completedSlides: Array.from(state.completedSlides),
          testScore: state.testScore,
          testCompleted: state.testCompleted
        };
        localStorage.setItem('courseState', JSON.stringify(stateToSave));
      });
    }
  }

  // Start the application
  init();
});

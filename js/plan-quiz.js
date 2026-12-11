/* The level quiz on /plan/: four questions per field, illustrative for now.
   Questions 1-3 score 0, 1 or 2 points each; the total places you at a level
   (0-1 beginner, 2-4 intermediate, 5-6 advanced). Question 4 picks the plan's style. */
window.FC_QUIZ = (function () {
  'use strict';
  var GOAL = { q: 'What do you want from it?', a: [['Understand how it works', 'theory'], ['Build things with it', 'hands'], ['Both', 'balanced']] };
  var Q = {
    ai: [
      { q: 'Matrices, gradients and probability?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you trained a model?', a: [['No', 0], ['In a class or a tutorial', 1], ['My own, on my own data', 2]] },
      { q: 'Can you explain attention in a transformer?', a: [['No', 0], ['Roughly', 1], ['Yes, and I have read the paper', 2]] },
      GOAL],
    robotics: [
      { q: 'Linear algebra and basic calculus?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you made a robot move, real or simulated?', a: [['No', 0], ['A kit or a simulator', 1], ['My own hardware', 2]] },
      { q: 'Can you write the kinematics of a two-link arm?', a: [['No', 0], ['With a reference', 1], ['Yes', 2]] },
      GOAL],
    quantum: [
      { q: 'Complex numbers and linear algebra?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you run a circuit on a simulator or a real device?', a: [['No', 0], ['A tutorial', 1], ['My own circuits', 2]] },
      { q: 'Can you explain why error correction is needed?', a: [['No', 0], ['Roughly', 1], ['Yes, with the maths', 2]] },
      GOAL],
    space: [
      { q: 'Newtonian mechanics and calculus?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you done an orbit calculation or a simulation?', a: [['No', 0], ['In a game or a class', 1], ['For a mission or a research project', 2]] },
      { q: 'Can you explain a Hohmann transfer?', a: [['No', 0], ['Roughly', 1], ['Yes, with the delta-v', 2]] },
      GOAL],
    biotech: [
      { q: 'Chemistry and basic statistics?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you worked at a bench or with sequencing data?', a: [['No', 0], ['A class lab', 1], ['My own experiments or analysis', 2]] },
      { q: 'Can you explain how CRISPR edits a gene?', a: [['No', 0], ['Roughly', 1], ['Yes, step by step', 2]] },
      GOAL],
    semiconductors: [
      { q: 'Circuits and basic physics?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you designed a circuit or a chip?', a: [['No', 0], ['A breadboard or a class project', 1], ['In an HDL, or taped one out', 2]] },
      { q: 'Can you explain how a transistor switches?', a: [['No', 0], ['Roughly', 1], ['Yes, down to the physics', 2]] },
      GOAL],
    nanotech: [
      { q: 'Chemistry and basic quantum mechanics?', a: [['Not really', 0], ['I can follow them', 1], ['I use them', 2]] },
      { q: 'Have you used a cleanroom or an electron microscope?', a: [['No', 0], ['Once, in a class', 1], ['In my own work', 2]] },
      { q: 'Can you explain why materials behave differently at the nanoscale?', a: [['No', 0], ['Roughly', 1], ['Yes, with examples', 2]] },
      GOAL]
  };
  function level(pts) { return pts <= 1 ? 'beginner' : pts <= 4 ? 'intermediate' : 'advanced'; }
  // ans: array of picked answer indexes (or undefined) per question
  function result(field, ans) {
    var qs = Q[field]; if (!qs) return null;
    var done = qs.every(function (q, i) { return ans[i] != null; });
    var pts = 0; for (var i = 0; i < 3; i++) if (ans[i] != null) pts += qs[i].a[ans[i]][1];
    return { done: done, level: level(pts), style: ans[3] != null ? qs[3].a[ans[3]][1] : 'balanced', pts: pts };
  }
  return { Q: Q, result: result };
})();

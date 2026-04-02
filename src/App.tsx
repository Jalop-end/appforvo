/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, 
  BrainCircuit, 
  MessageSquare, 
  Search, 
  ChevronRight, 
  CheckCircle2, 
  XCircle, 
  RefreshCw,
  Sparkles,
  Info
} from 'lucide-react';
import { VOCABULARY_DATA, VocabularyItem } from './vocabulary';
import { generateQuiz, QuizQuestion, getThinkingAnalysis } from './geminiService';
import ReactMarkdown from 'react-markdown';
import { cn } from './lib/utils';

type Tab = 'vocabulary' | 'quiz' | 'chat' | 'stats';

interface WordStats {
  attempts: number;
  correct: number;
  lastAttempt: number;
}

interface QuizResult {
  date: number;
  score: number;
  total: number;
  wordIds: number[];
}

interface UserProgress {
  wordStats: Record<number, WordStats>;
  quizHistory: QuizResult[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('vocabulary');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWord, setSelectedWord] = useState<VocabularyItem | null>(null);
  const [thinkingAnalysis, setThinkingAnalysis] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);

  // Progress State
  const [progress, setProgress] = useState<UserProgress>(() => {
    const saved = localStorage.getItem('leximaster_progress');
    return saved ? JSON.parse(saved) : { wordStats: {}, quizHistory: [] };
  });

  useEffect(() => {
    localStorage.setItem('leximaster_progress', JSON.stringify(progress));
  }, [progress]);

  // Quiz State
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [quizAttemptedWords, setQuizAttemptedWords] = useState<{id: number, correct: boolean}[]>([]);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Chat State
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', text: string }[]>([
    { role: 'model', text: "Hello! I'm your AI vocabulary tutor. How can I help you today? You can ask me about any word from your list or practice usage." }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  const filteredVocab = useMemo(() => {
    return VOCABULARY_DATA.filter(item => 
      item.term.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.definition.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [searchTerm]);

  const handleStartQuiz = async () => {
    setIsGeneratingQuiz(true);
    setQuizFinished(false);
    setQuizScore(0);
    setCurrentQuestionIndex(0);
    setQuizAttemptedWords([]);
    setQuizError(null);
    
    try {
      const questions = await generateQuiz(5);
      if (questions && questions.length > 0) {
        setQuizQuestions(questions);
      } else {
        setQuizError("Failed to generate quiz. Please try again.");
      }
    } catch (error) {
      setQuizError("An error occurred while generating the quiz.");
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleAnswerSubmit = (answer: string) => {
    setSelectedAnswer(answer);
    const currentQuestion = quizQuestions[currentQuestionIndex];
    const isCorrect = answer === currentQuestion.correctAnswer;
    
    if (isCorrect) {
      setQuizScore(prev => prev + 1);
    }

    setQuizAttemptedWords(prev => [...prev, { id: currentQuestion.wordId, correct: isCorrect }]);
    
    setTimeout(() => {
      if (currentQuestionIndex < quizQuestions.length - 1) {
        setCurrentQuestionIndex(prev => prev + 1);
        setSelectedAnswer(null);
      } else {
        setQuizFinished(true);
        // Record results to progress
        const updatedWordStats = { ...progress.wordStats };
        const attemptedWords = [...quizAttemptedWords, { id: currentQuestion.wordId, correct: isCorrect }];
        
        attemptedWords.forEach(attempt => {
          const stats = updatedWordStats[attempt.id] || { attempts: 0, correct: 0, lastAttempt: 0 };
          updatedWordStats[attempt.id] = {
            attempts: stats.attempts + 1,
            correct: stats.correct + (attempt.correct ? 1 : 0),
            lastAttempt: Date.now()
          };
        });

        const newQuizResult: QuizResult = {
          date: Date.now(),
          score: quizScore + (isCorrect ? 1 : 0),
          total: quizQuestions.length,
          wordIds: attemptedWords.map(w => w.id)
        };

        setProgress(prev => ({
          wordStats: updatedWordStats,
          quizHistory: [newQuizResult, ...prev.quizHistory].slice(0, 50) // Keep last 50
        }));
      }
    }, 2000);
  };

  const handleDeepAnalysis = async (word: string) => {
    setIsThinking(true);
    setThinkingAnalysis(null);
    try {
      const analysis = await getThinkingAnalysis(word);
      setThinkingAnalysis(analysis || "Could not generate analysis.");
    } catch (error) {
      setThinkingAnalysis("Error generating analysis.");
    } finally {
      setIsThinking(false);
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    
    const userMsg = chatInput;
    const newMessages = [...chatMessages, { role: 'user' as const, text: userMsg }];
    setChatMessages(newMessages);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const { getChatResponse } = await import('./geminiService');
      const responseText = await getChatResponse(newMessages);
      setChatMessages(prev => [...prev, { role: 'model', text: responseText || "No response." }]);
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', text: "Sorry, I encountered an error." }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <BrainCircuit className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">LexiMaster AI</h1>
          </div>
          
          <nav className="flex gap-1 bg-slate-100 p-1 rounded-xl">
            <button 
              onClick={() => setActiveTab('vocabulary')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                activeTab === 'vocabulary' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <BookOpen className="w-4 h-4" />
              Vocabulary
            </button>
            <button 
              onClick={() => setActiveTab('quiz')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                activeTab === 'quiz' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Sparkles className="w-4 h-4" />
              AI Quiz
            </button>
            <button 
              onClick={() => setActiveTab('chat')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                activeTab === 'chat' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <MessageSquare className="w-4 h-4" />
              Tutor Chat
            </button>
            <button 
              onClick={() => setActiveTab('stats')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                activeTab === 'stats' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Info className="w-4 h-4" />
              Progress
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'vocabulary' && (
            <motion.div 
              key="vocab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Search and Filters */}
              <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="relative w-full md:w-96">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <input 
                    type="text" 
                    placeholder="Search words or definitions..."
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="text-sm text-slate-500">
                  Showing {filteredVocab.length} of {VOCABULARY_DATA.length} words
                </div>
              </div>

              {/* Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-6 py-4 text-sm font-semibold text-slate-700">Term</th>
                        <th className="px-6 py-4 text-sm font-semibold text-slate-700">POS</th>
                        <th className="px-6 py-4 text-sm font-semibold text-slate-700">Definition</th>
                        <th className="px-6 py-4 text-sm font-semibold text-slate-700">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVocab.map((item) => (
                        <tr 
                          key={item.id} 
                          className="hover:bg-slate-50/50 transition-colors cursor-pointer group"
                          onClick={() => setSelectedWord(item)}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-indigo-600 group-hover:underline">{item.term}</span>
                              {progress.wordStats[item.id] && (
                                progress.wordStats[item.id].correct / progress.wordStats[item.id].attempts < 0.5 ? (
                                  <span title="Struggling" className="w-2 h-2 bg-rose-500 rounded-full" />
                                ) : progress.wordStats[item.id].attempts >= 3 && progress.wordStats[item.id].correct / progress.wordStats[item.id].attempts >= 0.8 ? (
                                  <span title="Mastered" className="w-2 h-2 bg-emerald-500 rounded-full" />
                                ) : null
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-xs font-medium px-2 py-1 bg-slate-100 rounded-md text-slate-600 uppercase">
                              {item.partOfSpeech}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-slate-600 text-sm leading-relaxed">
                            {item.definition}
                          </td>
                          <td className="px-6 py-4">
                            <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-indigo-400 transition-colors" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'quiz' && (
            <motion.div 
              key="quiz"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="max-w-3xl mx-auto"
            >
              {!quizQuestions.length && !isGeneratingQuiz && (
                <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center space-y-6 shadow-xl">
                  <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto">
                    <BrainCircuit className="w-10 h-10 text-indigo-600" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold">Ready for a challenge?</h2>
                    <p className="text-slate-500">Our AI will generate a sophisticated quiz based on your vocabulary list to test your mastery.</p>
                  </div>
                  
                  {quizError && (
                    <div className="p-4 bg-rose-50 text-rose-700 rounded-xl text-sm font-medium border border-rose-100">
                      {quizError}
                    </div>
                  )}

                  <button 
                    onClick={handleStartQuiz}
                    className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 active:scale-95"
                  >
                    Generate AI Quiz
                  </button>
                </div>
              )}

              {isGeneratingQuiz && (
                <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center space-y-6">
                  <RefreshCw className="w-12 h-12 text-indigo-600 animate-spin mx-auto" />
                  <p className="text-slate-600 font-medium">AI is crafting your personalized quiz questions...</p>
                </div>
              )}

              {quizQuestions.length > 0 && !quizFinished && (
                <div className="space-y-6">
                  <div className="flex justify-between items-end">
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Question {currentQuestionIndex + 1} of {quizQuestions.length}</span>
                      <h2 className="text-2xl font-bold text-slate-800">Test Your Knowledge</h2>
                    </div>
                    <div className="text-sm font-medium text-slate-500">Score: {quizScore}</div>
                  </div>

                  <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-lg space-y-8">
                    <div className="text-lg font-medium text-slate-700 leading-relaxed">
                      {quizQuestions[currentQuestionIndex].question}
                    </div>

                    <div className="grid gap-3">
                      {quizQuestions[currentQuestionIndex].options?.map((option, idx) => {
                        const isCorrect = option === quizQuestions[currentQuestionIndex].correctAnswer;
                        const isSelected = selectedAnswer === option;
                        
                        return (
                          <button
                            key={idx}
                            disabled={selectedAnswer !== null}
                            onClick={() => handleAnswerSubmit(option)}
                            className={cn(
                              "w-full text-left p-5 rounded-2xl border-2 transition-all flex items-center justify-between group",
                              selectedAnswer === null 
                                ? "border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/30" 
                                : isSelected 
                                  ? isCorrect ? "border-emerald-500 bg-emerald-50" : "border-rose-500 bg-rose-50"
                                  : isCorrect ? "border-emerald-500 bg-emerald-50/50" : "border-slate-100 opacity-50"
                            )}
                          >
                            <span className="font-medium">{option}</span>
                            {selectedAnswer !== null && isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                            {selectedAnswer !== null && isSelected && !isCorrect && <XCircle className="w-5 h-5 text-rose-600" />}
                          </button>
                        );
                      })}
                    </div>

                    {selectedAnswer && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={cn(
                          "p-6 rounded-2xl",
                          selectedAnswer === quizQuestions[currentQuestionIndex].correctAnswer 
                            ? "bg-emerald-50 text-emerald-800" 
                            : "bg-rose-50 text-rose-800"
                        )}
                      >
                        <div className="font-bold mb-1">
                          {selectedAnswer === quizQuestions[currentQuestionIndex].correctAnswer ? "Correct!" : "Not quite..."}
                        </div>
                        <p className="text-sm leading-relaxed">{quizQuestions[currentQuestionIndex].explanation}</p>
                      </motion.div>
                    )}
                  </div>
                </div>
              )}

              {quizFinished && (
                <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center space-y-8 shadow-xl">
                  <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-12 h-12 text-indigo-600" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-3xl font-bold">Quiz Complete!</h2>
                    <p className="text-slate-500 text-lg">You scored <span className="text-indigo-600 font-bold">{quizScore}</span> out of {quizQuestions.length}</p>
                  </div>
                  <div className="flex gap-4 justify-center">
                    <button 
                      onClick={handleStartQuiz}
                      className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg active:scale-95"
                    >
                      Try Another Quiz
                    </button>
                    <button 
                      onClick={() => setActiveTab('vocabulary')}
                      className="px-8 py-4 bg-slate-100 text-slate-700 rounded-2xl font-bold hover:bg-slate-200 transition-all active:scale-95"
                    >
                      Review Words
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

                  {activeTab === 'chat' && (
            <motion.div 
              key="chat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl mx-auto h-[calc(100vh-12rem)] flex flex-col bg-white border border-slate-200 rounded-3xl shadow-lg overflow-hidden"
            >
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center">
                  <BrainCircuit className="text-white w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">Lexi AI Tutor</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                    Online & Ready to teach
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {chatMessages.map((msg, idx) => (
                  <div 
                    key={idx}
                    className={cn(
                      "flex",
                      msg.role === 'user' ? "justify-end" : "justify-start"
                    )}
                  >
                    <div className={cn(
                      "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                      msg.role === 'user' 
                        ? "bg-indigo-600 text-white rounded-tr-none" 
                        : "bg-slate-100 text-slate-800 rounded-tl-none"
                    )}>
                      <div className="markdown-body prose prose-sm max-w-none prose-slate">
                        <ReactMarkdown>
                          {msg.text}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-slate-100 p-4 rounded-2xl rounded-tl-none flex gap-1">
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></span>
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.4s]"></span>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100">
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Ask about a word, usage, or synonyms..."
                    className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  />
                  <button 
                    onClick={handleSendMessage}
                    disabled={isChatLoading || !chatInput.trim()}
                    className="bg-indigo-600 text-white p-3 rounded-xl hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'stats' && (
            <motion.div 
              key="stats"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl mx-auto space-y-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Words Attempted</h4>
                  <div className="text-3xl font-black text-slate-800">{Object.keys(progress.wordStats).length}</div>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Quizzes Completed</h4>
                  <div className="text-3xl font-black text-slate-800">{progress.quizHistory.length}</div>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Avg. Accuracy</h4>
                  <div className="text-3xl font-black text-slate-800">
                    {progress.quizHistory.length > 0 
                      ? Math.round((progress.quizHistory.reduce((acc, q) => acc + q.score, 0) / progress.quizHistory.reduce((acc, q) => acc + q.total, 0)) * 100)
                      : 0}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Problem Words */}
                <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <XCircle className="text-rose-500 w-6 h-6" />
                    Problem Words
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(progress.wordStats)
                      .filter(([_, stats]) => stats.correct / stats.attempts < 0.5)
                      .sort((a, b) => (a[1].correct / a[1].attempts) - (b[1].correct / b[1].attempts))
                      .slice(0, 5)
                      .map(([id, stats]) => {
                        const word = VOCABULARY_DATA.find(w => w.id === parseInt(id));
                        return (
                          <div key={id} className="flex items-center justify-between p-4 bg-rose-50 rounded-2xl border border-rose-100">
                            <span className="font-bold text-rose-700">{word?.term}</span>
                            <span className="text-xs font-bold text-rose-500">{Math.round((stats.correct / stats.attempts) * 100)}% accuracy</span>
                          </div>
                        );
                      })}
                    {Object.entries(progress.wordStats).filter(([_, stats]) => stats.correct / stats.attempts < 0.5).length === 0 && (
                      <p className="text-slate-400 text-center py-8 italic">No problem words yet. Keep practicing!</p>
                    )}
                  </div>
                </div>

                {/* Mastered Words */}
                <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <CheckCircle2 className="text-emerald-500 w-6 h-6" />
                    Mastered Words
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(progress.wordStats)
                      .filter(([_, stats]) => stats.attempts >= 3 && stats.correct / stats.attempts >= 0.8)
                      .sort((a, b) => (b[1].correct / b[1].attempts) - (a[1].correct / a[1].attempts))
                      .slice(0, 5)
                      .map(([id, stats]) => {
                        const word = VOCABULARY_DATA.find(w => w.id === parseInt(id));
                        return (
                          <div key={id} className="flex items-center justify-between p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                            <span className="font-bold text-emerald-700">{word?.term}</span>
                            <span className="text-xs font-bold text-emerald-500">{stats.attempts} attempts</span>
                          </div>
                        );
                      })}
                    {Object.entries(progress.wordStats).filter(([_, stats]) => stats.attempts >= 3 && stats.correct / stats.attempts >= 0.8).length === 0 && (
                      <p className="text-slate-400 text-center py-8 italic">Master words by getting them right consistently!</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Quiz History */}
              <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                <h3 className="text-xl font-bold">Quiz History</h3>
                <div className="space-y-4">
                  {progress.quizHistory.map((quiz, idx) => (
                    <div key={idx} className="flex items-center justify-between p-4 border-b border-slate-100 last:border-0">
                      <div className="space-y-1">
                        <div className="font-bold text-slate-800">Quiz #{progress.quizHistory.length - idx}</div>
                        <div className="text-xs text-slate-400">{new Date(quiz.date).toLocaleDateString()} at {new Date(quiz.date).toLocaleTimeString()}</div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-sm font-bold text-indigo-600">{quiz.score} / {quiz.total}</div>
                        <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-indigo-500" 
                            style={{ width: `${(quiz.score / quiz.total) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  {progress.quizHistory.length === 0 && (
                    <p className="text-slate-400 text-center py-8 italic">No quiz history yet.</p>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Word Detail Modal */}
      <AnimatePresence>
        {selectedWord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedWord(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-8 space-y-6">
                <div className="flex justify-between items-start">
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <h2 className="text-4xl font-black text-slate-800 tracking-tight">{selectedWord.term}</h2>
                      <span className="text-sm font-bold px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full uppercase">
                        {selectedWord.partOfSpeech}
                      </span>
                    </div>
                    <p className="text-xl text-slate-600 font-medium leading-relaxed">
                      {selectedWord.definition}
                    </p>
                  </div>
                  <button 
                    onClick={() => setSelectedWord(null)}
                    className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                  >
                    <XCircle className="w-8 h-8 text-slate-300" />
                  </button>
                </div>

                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Example Usage</h4>
                  <p className="text-lg text-slate-700 italic leading-relaxed">
                    "{selectedWord.exampleSentence}"
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Info className="w-4 h-4 text-indigo-500" />
                      AI Deep Analysis
                    </h4>
                    {!thinkingAnalysis && !isThinking && (
                      <button 
                        onClick={() => handleDeepAnalysis(selectedWord.term)}
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        <Sparkles className="w-3 h-3" />
                        Run Thinking Analysis
                      </button>
                    )}
                  </div>

                  {isThinking && (
                    <div className="flex items-center gap-3 text-slate-500 text-sm animate-pulse">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Gemini is performing deep linguistic analysis...
                    </div>
                  )}

                  {thinkingAnalysis && (
                    <div className="bg-indigo-50/50 p-6 rounded-2xl border border-indigo-100 max-h-64 overflow-y-auto">
                      <div className="markdown-body prose prose-sm prose-indigo max-w-none">
                        <ReactMarkdown>
                          {thinkingAnalysis}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="bg-slate-50 p-4 flex justify-end">
                <button 
                  onClick={() => setSelectedWord(null)}
                  className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-100 transition-all"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000'

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
    },
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || 'Request failed')
  }

  return response.json()
}

function formatClock(seconds) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function sleep(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function App() {
  const [phase, setPhase] = useState('setup')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [speechSupported, setSpeechSupported] = useState(true)
  const [micStatus, setMicStatus] = useState('off')
  const [aiSpeaking, setAiSpeaking] = useState(false)

  const [studentName, setStudentName] = useState('')
  const [language, setLanguage] = useState('JavaScript')
  const [sessionId, setSessionId] = useState('')

  const [gdTopic, setGdTopic] = useState('')
  const [gdTimer, setGdTimer] = useState(420)
  const [gdTranscript, setGdTranscript] = useState('')
  const [gdScore, setGdScore] = useState(null)
  const [gdFeedback, setGdFeedback] = useState('')
  const [agentASeconds, setAgentASeconds] = useState(30)
  const [agentBSeconds, setAgentBSeconds] = useState(30)
  const [agentASpeech, setAgentASpeech] = useState('')
  const [agentBSpeech, setAgentBSpeech] = useState('')
  const [gdStage, setGdStage] = useState('agents')

  const [questions, setQuestions] = useState([])
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [questionAnswer, setQuestionAnswer] = useState('')
  const [answerMap, setAnswerMap] = useState({})
  const [assignmentTimer, setAssignmentTimer] = useState(600)
  const [questionTimer, setQuestionTimer] = useState(60)
  const [assignmentScore, setAssignmentScore] = useState(null)
  const [assignmentFeedback, setAssignmentFeedback] = useState('')

  const [resumeFile, setResumeFile] = useState(null)
  const [hrQuestions, setHrQuestions] = useState([])
  const [hrIndex, setHrIndex] = useState(0)
  const [hrAnswer, setHrAnswer] = useState('')
  const [hrAnswers, setHrAnswers] = useState([])
  const [hrTimer, setHrTimer] = useState(60)
  const [hrScore, setHrScore] = useState(null)
  const [hrFeedback, setHrFeedback] = useState('')

  const [report, setReport] = useState(null)

  const recognitionRef = useRef(null)
  const micTargetRef = useRef('')
  const autoRestartMicRef = useRef(false)
  const currentPhaseRef = useRef('setup')
  const gdFlowStartedRef = useRef(false)

  const current = useMemo(() => questions[currentQuestion], [questions, currentQuestion])

  useEffect(() => {
    currentPhaseRef.current = phase
  }, [phase])

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSpeechSupported(false)
      return
    }

    const recognition = new SpeechRecognition()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event) => {
      let transcript = ''
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += `${event.results[i][0].transcript} `
      }

      const finalText = transcript.trim()
      const target = micTargetRef.current
      if (target === 'gd') setGdTranscript(finalText)
      if (target === 'assignment-text') setQuestionAnswer(finalText)
      if (target === 'hr') setHrAnswer(finalText)
    }

    recognition.onerror = () => {
      setMicStatus('off')
    }

    recognition.onend = () => {
      setMicStatus('off')
      if (!autoRestartMicRef.current) return
      window.setTimeout(() => {
        try {
          recognition.start()
          setMicStatus('on')
        } catch {
          setMicStatus('off')
        }
      }, 120)
    }

    recognitionRef.current = recognition

    return () => {
      autoRestartMicRef.current = false
      try {
        recognition.stop()
      } catch {
        setMicStatus('off')
      }
    }
  }, [])

  function stopMic() {
    autoRestartMicRef.current = false
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        setMicStatus('off')
      }
    }
    setMicStatus('off')
  }

  function startMic(target) {
    if (!recognitionRef.current) return
    micTargetRef.current = target
    autoRestartMicRef.current = true
    try {
      recognitionRef.current.start()
      setMicStatus('on')
    } catch {
      setMicStatus('off')
    }
  }

  async function speakText(text) {
    if (!window.speechSynthesis || !text) return
    stopMic()
    setAiSpeaking(true)
    window.speechSynthesis.cancel()
    await new Promise((resolve) => {
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'en-US'
      utter.rate = 1
      utter.pitch = 1
      utter.onend = () => resolve()
      utter.onerror = () => resolve()
      window.speechSynthesis.speak(utter)
    })
    setAiSpeaking(false)
  }

  useEffect(() => {
    if (phase !== 'gd') return undefined
    const timer = window.setInterval(() => {
      setGdTimer((prev) => {
        if (prev <= 1) {
          submitGd(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [phase])

  useEffect(() => {
    async function runGdAgents() {
      gdFlowStartedRef.current = true

      setGdStage('agent-a')
      setAgentASeconds(30)
      const timerA = window.setInterval(() => {
        setAgentASeconds((prev) => (prev > 0 ? prev - 1 : 0))
      }, 1000)
      await Promise.all([speakText(`Agent A: ${agentASpeech}`), sleep(30000)])
      window.clearInterval(timerA)
      setAgentASeconds(0)

      if (currentPhaseRef.current !== 'gd') return

      setGdStage('agent-b')
      setAgentBSeconds(30)
      const timerB = window.setInterval(() => {
        setAgentBSeconds((prev) => (prev > 0 ? prev - 1 : 0))
      }, 1000)
      await Promise.all([speakText(`Agent B: ${agentBSpeech}`), sleep(30000)])
      window.clearInterval(timerB)
      setAgentBSeconds(0)

      if (currentPhaseRef.current !== 'gd') return

      setGdStage('student')
      await speakText('Now it is your turn. Please answer by voice. Your microphone is now active.')
      startMic('gd')
    }

    if (phase === 'gd' && agentASpeech && agentBSpeech && !gdFlowStartedRef.current) {
      runGdAgents()
    }
  }, [phase, agentASpeech, agentBSpeech])

  useEffect(() => {
    if (phase !== 'assignment') return undefined
    const allTimer = window.setInterval(() => {
      setAssignmentTimer((prev) => {
        if (prev <= 1) {
          submitAssignment(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(allTimer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'assignment') return undefined
    const perQuestionTimer = window.setInterval(() => {
      setQuestionTimer((prev) => {
        if (prev <= 1) {
          goNextQuestion(true)
          return 60
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(perQuestionTimer)
  }, [phase, currentQuestion])

  useEffect(() => {
    async function speakQuestion() {
      if (phase !== 'assignment' || !current) return
      setQuestionTimer(60)

      const optionsText =
        current.questionType === 'mcq'
          ? `Options are: ${current.options?.map((opt, index) => `${index + 1}. ${opt}`).join(', ') || ''}`
          : 'Please answer in voice. Typing is disabled.'

      await speakText(`Question ${currentQuestion + 1}. ${current.question}. ${optionsText}`)

      if (current.questionType === 'text') {
        setQuestionAnswer('')
        startMic('assignment-text')
      } else {
        stopMic()
      }
    }

    speakQuestion()
  }, [phase, currentQuestion, current])

  useEffect(() => {
    if (phase !== 'hr' || hrQuestions.length === 0) return undefined
    const timer = window.setInterval(() => {
      setHrTimer((prev) => {
        if (prev <= 1) {
          nextHrQuestion(true)
          return 60
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [phase, hrIndex, hrQuestions.length])

  useEffect(() => {
    async function speakHrQuestion() {
      if (phase !== 'hr' || !hrQuestions[hrIndex]) return
      setHrTimer(60)
      setHrAnswer('')
      await speakText(`HR question ${hrIndex + 1}. ${hrQuestions[hrIndex]}`)
      startMic('hr')
    }

    speakHrQuestion()
  }, [phase, hrIndex, hrQuestions])

  useEffect(() => {
    if (phase !== 'gd' && phase !== 'assignment' && phase !== 'hr') {
      stopMic()
    }
  }, [phase])

  async function startSession(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const data = await api('/api/session/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName, language }),
      })

      setSessionId(data.sessionId)
      setGdTopic(data.topic)
      setGdTimer(420)
      setGdTranscript('')
      setAgentASeconds(30)
      setAgentBSeconds(30)
      setGdStage('agents')
      gdFlowStartedRef.current = false
      setPhase('gd')

      const [agentA, agentB] = await Promise.all([
        api('/api/gd/agent-talk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: data.topic, agentName: 'Agent A' }),
        }),
        api('/api/gd/agent-talk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: data.topic, agentName: 'Agent B' }),
        }),
      ])

      setAgentASpeech(agentA.speech)
      setAgentBSpeech(agentB.speech)
    } catch (err) {
      setError(err.message || 'Unable to start session')
    } finally {
      setLoading(false)
    }
  }

  async function submitGd(fromTimer = false) {
    if (!fromTimer && !gdTranscript.trim()) return
    stopMic()
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/gd/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, transcript: gdTranscript }),
      })

      setGdScore(data.score)
      setGdFeedback(data.feedback)

      const assignmentData = await api('/api/assignment/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })

      setQuestions(assignmentData.questions)
      setCurrentQuestion(0)
      setAnswerMap({})
      setQuestionAnswer('')
      setAssignmentTimer(600)
      setQuestionTimer(60)
      setPhase('assignment')
    } catch (err) {
      setError(err.message || 'Unable to submit GD round')
    } finally {
      setLoading(false)
    }
  }

  function goNextQuestion(fromTimer = false) {
    if (!current) return

    const currentAnswer = questionAnswer.trim()
    const nextMap = { ...answerMap, [current.id]: current.questionType === 'mcq' ? questionAnswer : currentAnswer }
    setAnswerMap(nextMap)

    if (currentQuestion >= questions.length - 1) {
      if (current.questionType === 'mcq' || currentAnswer || fromTimer) {
        submitAssignment(true, nextMap)
      }
      return
    }

    setCurrentQuestion((prev) => prev + 1)
    setQuestionAnswer('')
    setQuestionTimer(60)
  }

  async function submitAssignment(fromAuto = false, preparedMap = null) {
    if (!fromAuto && current?.questionType === 'text' && !questionAnswer.trim()) return

    stopMic()
    setLoading(true)
    setError('')

    try {
      const finalMap =
        preparedMap ||
        (current
          ? {
              ...answerMap,
              [current.id]: current.questionType === 'mcq' ? questionAnswer : questionAnswer.trim(),
            }
          : answerMap)

      const answers = questions.map((question) => ({
        id: question.id,
        answer: finalMap[question.id] || '',
      }))

      const data = await api('/api/assignment/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, answers }),
      })

      setAssignmentScore(data.score)
      setAssignmentFeedback(data.feedback)
      setPhase('hr-upload')
    } catch (err) {
      setError(err.message || 'Unable to submit assignment round')
    } finally {
      setLoading(false)
    }
  }

  async function uploadResumeAndStartHr(event) {
    event.preventDefault()
    if (!resumeFile) {
      setError('Please upload resume to continue')
      return
    }

    setLoading(true)
    setError('')

    try {
      const form = new FormData()
      form.append('resume', resumeFile)
      form.append('sessionId', sessionId)

      const response = await fetch(`${API_BASE}/api/hr/questions`, {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        const text = await response.text()
        throw new Error(text || 'Unable to process resume')
      }

      const data = await response.json()
      setHrQuestions(data.questions)
      setHrIndex(0)
      setHrAnswers([])
      setHrAnswer('')
      setHrTimer(60)
      setPhase('hr')
    } catch (err) {
      setError(err.message || 'Unable to start HR round')
    } finally {
      setLoading(false)
    }
  }

  function nextHrQuestion(fromTimer = false) {
    const question = hrQuestions[hrIndex]
    if (!question) return

    const answerText = fromTimer && !hrAnswer.trim() ? '' : hrAnswer.trim()
    const updated = [...hrAnswers, { question, answer: answerText }]
    setHrAnswers(updated)

    if (hrIndex >= hrQuestions.length - 1) {
      stopMic()
      submitHr(updated)
      return
    }

    setHrIndex((prev) => prev + 1)
    setHrAnswer('')
    setHrTimer(60)
  }

  async function submitHr(collectedAnswers) {
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/hr/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, answers: collectedAnswers }),
      })

      setHrScore(data.score)
      setHrFeedback(data.feedback)

      const reportData = await api(`/api/report/${sessionId}`)
      setReport(reportData)
      stopMic()
      setPhase('report')
    } catch (err) {
      setError(err.message || 'Unable to submit HR round')
    } finally {
      setLoading(false)
    }
  }

  function downloadReport() {
    if (!report) return
    const lines = [
      'PRE-CALL INTERVIEW REPORT',
      `Student: ${report.studentName}`,
      `Language: ${report.language}`,
      `Total: ${report.total}/${report.outOf}`,
      '',
      ...report.rounds.map((round) => `${round.round}: ${round.score}/${round.outOf} (${round.band}) - ${round.feedback}`),
      '',
      'Strengths:',
      ...report.strengths.map((item) => `- ${item}`),
      '',
      'Improvements:',
      ...report.improvements.map((item) => `- ${item}`),
      '',
      `Resume rate for high-paying jobs: ${report.resumeRate}%`,
    ]

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${report.studentName || 'student'}-final-report.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="layout">
      <header className="headerPanel">
        <h1>AI Interview Pre-Call Platform</h1>
        <p>3 rounds: Group Discussion (10), Online Assignment (10), HR Interview (10)</p>
        <p className="statusBar">
          AI Voice: {aiSpeaking ? 'Speaking' : 'Idle'} | Mic: {micStatus === 'on' ? 'ON' : 'OFF'}
        </p>
      </header>

      {error ? <p className="error">{error}</p> : null}
      {!speechSupported && (
        <p className="error">This browser does not support voice mode. Use latest Chrome or Edge for mic + AI voice.</p>
      )}

      {phase === 'setup' && (
        <section className="card stack">
          <h2>Candidate Setup</h2>
          <form onSubmit={startSession} className="stack">
            <input
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              placeholder="Student name"
              required
            />
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option>JavaScript</option>
              <option>Python</option>
              <option>Java</option>
              <option>C++</option>
            </select>
            <button disabled={loading || !speechSupported} type="submit">
              {loading ? 'Starting...' : 'Start Round 1: Group Discussion'}
            </button>
          </form>
        </section>
      )}

      {phase === 'gd' && (
        <section className="card stack">
          <h2>Round 1: Group Discussion</h2>
          <p>
            <strong>Topic (AI random):</strong> {gdTopic}
          </p>
          <p>
            <strong>Total time:</strong> {formatClock(gdTimer)} / 07:00
          </p>

          <div className="agentGrid">
            <article className={`agentCard ${gdStage !== 'agent-a' ? 'ok' : 'late'}`}>
              <h3>Agent A</h3>
              <p>{agentASpeech}</p>
              <p>Speaking timer: {formatClock(agentASeconds)}</p>
            </article>
            <article className={`agentCard ${gdStage === 'student' ? 'ok' : 'late'}`}>
              <h3>Agent B</h3>
              <p>{agentBSpeech}</p>
              <p>Speaking timer: {formatClock(agentBSeconds)}</p>
            </article>
          </div>

          <div className="voiceBoard">
            <strong>Student Voice Transcript</strong>
            <p>{gdTranscript || 'Waiting for your voice response...'}</p>
          </div>

          <p className={micStatus === 'on' ? 'micOn' : 'micOff'}>
            {micStatus === 'on' ? 'Mic is ON for your response' : 'Mic is OFF while AI agents are speaking'}
          </p>

          <button disabled={loading || !gdTranscript.trim()} onClick={() => submitGd(false)}>
            {loading ? 'Evaluating...' : 'Submit GD & Go to Round 2'}
          </button>

          {gdScore !== null && (
            <p>
              GD Score: {gdScore}/10 | Feedback: {gdFeedback}
            </p>
          )}
        </section>
      )}

      {phase === 'assignment' && (
        <section className="card stack">
          <h2>Round 2: Online Assignment</h2>
          <p>Section split: Aptitude + Technical ({language})</p>
          <p>
            80% MCQ + 20% Voice text answers | Overall timer: {formatClock(assignmentTimer)} / 10:00 | Question timer:{' '}
            {formatClock(questionTimer)} / 01:00
          </p>

          {current && (
            <div className="stack">
              <p>
                <strong>
                  Q{currentQuestion + 1} ({current.type} • {current.questionType === 'mcq' ? 'MCQ' : 'Voice Text'})
                </strong>{' '}
                {current.question}
              </p>

              {current.questionType === 'mcq' ? (
                <div className="stack">
                  {current.options?.map((option) => (
                    <label key={option} className="optionRow">
                      <input
                        type="radio"
                        name={`q-${current.id}`}
                        checked={questionAnswer === option}
                        onChange={() => setQuestionAnswer(option)}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="voiceBoard">
                  <strong>Voice Answer Transcript</strong>
                  <p>{questionAnswer || 'Mic is listening... answer by voice only.'}</p>
                </div>
              )}

              <p className={micStatus === 'on' ? 'micOn' : 'micOff'}>
                {current.questionType === 'text'
                  ? micStatus === 'on'
                    ? 'Mic is ON for this question'
                    : 'Mic is OFF while AI asks the question'
                  : 'MCQ mode: select one correct option'}
              </p>

              <div className="row">
                <button onClick={() => goNextQuestion(false)}>
                  {currentQuestion === questions.length - 1 ? 'Finish & Submit' : 'Next Question'}
                </button>
                <button onClick={() => submitAssignment(false)} className="secondary">
                  Submit Now
                </button>
              </div>
            </div>
          )}

          {assignmentScore !== null && (
            <p>
              Assignment Score: {assignmentScore}/10 | {assignmentFeedback}
            </p>
          )}
        </section>
      )}

      {phase === 'hr-upload' && (
        <section className="card stack">
          <h2>Round 3: HR Interview</h2>
          <p>Upload your resume to start AI HR interview.</p>
          <form onSubmit={uploadResumeAndStartHr} className="stack">
            <input
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              onChange={(event) => setResumeFile(event.target.files?.[0] || null)}
              required
            />
            <button disabled={loading || !speechSupported} type="submit">
              {loading ? 'Processing Resume...' : 'Upload Resume & Start HR'}
            </button>
          </form>
        </section>
      )}

      {phase === 'hr' && (
        <section className="card stack">
          <h2>Round 3: HR Interview (AI Agent)</h2>
          <p>
            Question {hrIndex + 1} of {hrQuestions.length} | Answer time: {formatClock(hrTimer)} / 01:00
          </p>

          <article className="agentCard ok">
            <h3>HR AI Agent</h3>
            <p>{hrQuestions[hrIndex]}</p>
          </article>

          <div className="voiceBoard">
            <strong>Voice Answer Transcript</strong>
            <p>{hrAnswer || 'Mic is listening... answer by voice only.'}</p>
          </div>

          <p className={micStatus === 'on' ? 'micOn' : 'micOff'}>
            {micStatus === 'on' ? 'Mic is ON for your response' : 'Mic is OFF while AI asks'}
          </p>

          <button onClick={() => nextHrQuestion(false)}>
            {hrIndex === hrQuestions.length - 1 ? 'Submit HR Round' : 'Next HR Question'}
          </button>

          {hrScore !== null && (
            <p>
              HR Score: {hrScore}/10 | {hrFeedback}
            </p>
          )}
        </section>
      )}

      {phase === 'report' && report && (
        <section className="card stack">
          <h2>Final Report</h2>
          <p>
            <strong>{report.studentName}</strong> | Language: {report.language}
          </p>
          <p>
            <strong>Total Score:</strong> {report.total}/{report.outOf}
          </p>
          <ul>
            {report.rounds.map((round) => (
              <li key={round.round}>
                {round.round}: {round.score}/{round.outOf} ({round.band}) - {round.feedback}
              </li>
            ))}
          </ul>
          <p>
            <strong>Strengths:</strong> {report.strengths.join(' | ')}
          </p>
          <p>
            <strong>Need to Improve:</strong> {report.improvements.join(' | ')}
          </p>
          <p>
            <strong>Resume Rate for High-Paying Jobs:</strong> {report.resumeRate}%
          </p>
          <button onClick={downloadReport}>Download Report</button>
        </section>
      )}
    </main>
  )
}

export default App

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from "@google/genai";
import { FileAudio, Settings2, Upload, FileMusic, CheckCircle2, Trash2, Edit2, X, Save, Copy, Check, Brain, Target, FileText, Sparkles, Plus } from "lucide-react";
import { useState, useRef, ChangeEvent, MouseEvent, useEffect, ReactNode, DragEvent } from "react";

const TEMPLATE_PROMPTS: Record<string, string> = {
  transcript: "Por favor, transcribe este archivo de audio con la mayor precisión posible. No agregues nada más, solo la transcripción literal del audio.",
  technical: "Actúa como un entrenador experto de pádel. Analiza este audio de mi clase o partido y proporciona un resumen estructurado enfocado en: 1) Golpes trabajados (derecha, revés, voleas, bandeja, víbora, remate), 2) Posicionamiento en pista y táctica, y 3) Correcciones técnicas clave. Usa un tono motivador pero exigente.",
  action_plan: "Actúa como un coach de pádel de alto rendimiento. Escucha este audio y extrae una lista clara y accionable de: 1) Los 3 principales errores a corregir (puntos débiles), 2) Ejercicios o 'deberes' para enfocar en el próximo peloteo o partido.",
  mental: "Actúa como un psicólogo deportivo de pádel. Resume este audio destacando las sensaciones en pista, el nivel de confianza, la frustración, la compenetración con el compañero y el estado mental general.",
  individual: `Actúa como un entrenador de pádel de alto rendimiento analizando una clase individual. Escucha el audio y genera el siguiente informe estructurado:

**FICHA DE SESIÓN**
Extrae del audio: Fecha | Nombre del alumno | Nivel/Grupo | Objetivo principal de la sesión.

**BLOQUE 1 — Foco Técnico del Día**
- ¿Qué se ha trabajado?: Describe el gesto o situación técnica principal de la sesión.
- Concepto clave más repetido: La frase o corrección en la que el entrenador más ha insistido (cítala literalmente si aparece en el audio).

**BLOQUE 2 — Embudo de Correcciones**
- Error crítico de la sesión: El fallo que ha bloqueado el juego o se ha corregido más de 5 veces.
- Errores secundarios: Detalles de posición, empuñadura o pies mencionados.

**BLOQUE 3 — Línea de Tiempo y Evolución**
- Fase Inicial (ejercicio estático/carro): Cómo ha asimilado el gesto técnico al principio.
- Fase Final (juego real/puntos): ¿Ha aplicado la corrección bajo presión en los últimos minutos? Analiza los comentarios del tramo final del audio.

**BLOQUE 4 — Conclusiones para el Alumno**
- Nota positiva: Aspecto que ya domina o ha mejorado claramente en esta sesión.
- Tarea para casa: Qué debe automatizar mentalmente antes de la próxima clase.`,

  grupal: `Actúa como un entrenador de pádel analizando una clase grupal o en pareja. Sigue estas fases de análisis:

FASE 1 — EXTRACCIÓN: Identifica todos los nombres de alumnos mencionados por el entrenador en el audio.
FASE 2 — MAPEO: Para cada nombre, agrupa cronológicamente todas las frases de feedback correctivo y de refuerzo dirigidas a ese alumno.
FASE 3 — SÍNTESIS: Genera el informe completo con la siguiente estructura:

**FICHA DE SESIÓN**
Extrae del audio: Fecha | Lista de alumnos detectados | Objetivo táctico de la pareja/grupo.

**SECCIÓN TÁCTICA GRUPAL**
- Sincronización de la pareja/grupo: Análisis de la cobertura de espacios (¿Suben juntos a la red? ¿Dejan libre el centro? ¿Quién canta las bolas?).
- Dinámica de comunicación: ¿Se comunican antes del saque o durante el punto?

**PERFILES INDIVIDUALES DE RENDIMIENTO**
(Repite este bloque para cada jugador identificado en el audio)

[Nombre del Jugador]
- Correcciones técnicas específicas: Extractos literales del audio dirigidos a este alumno.
- Punto de mejora prioritario: El error técnico en el que debe enfocarse individualmente.
- Actitud y gestión del error: Nivel de autoexigencia percibido (frustración vs. foco en la siguiente bola).
- Su mejor momento de la clase: Frase de felicitación personalizada detectada en el audio.`,
};

interface CustomTemplate {
  id: string;
  name: string;
  prompt: string;
}

const PRESETS = [
  { id: "technical", name: "Resumen Técnico", desc: "Golpes, táctica y técnica", icon: Settings2, emoji: "🎾" },
  { id: "action_plan", name: "Puntos de Mejora", desc: "Errores y deberes prácticos", icon: Target, emoji: "🎯" },
  { id: "mental", name: "Diario Mental", desc: "Sensaciones y psicología", icon: Brain, emoji: "🧠" },
  { id: "transcript", name: "Solo Transcripción", desc: "Conversión literal del audio", icon: FileText, emoji: "📝" },
  { id: "individual", name: "Clase Individual", desc: "Progresión dinámica y evolución", icon: Target, emoji: "👤" },
  { id: "grupal", name: "Clase Grupal", desc: "Perfiles individuales por alumno", icon: Brain, emoji: "👥" },
];

interface MarkdownRendererProps {
  content: string;
}

function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const lines = content.split('\n');
  const elements: ReactNode[] = [];
  
  let currentList: ReactNode[] = [];
  let listKey = 0;

  const parseInline = (text: string): ReactNode[] => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx} className="font-extrabold text-black">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  const flushList = () => {
    if (currentList.length > 0) {
      elements.push(
        <ul key={`list-${listKey++}`} className="list-disc pl-6 my-2.5 space-y-1.5 text-gray-700">
          {currentList}
        </ul>
      );
      currentList = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Check for headers
    if (line.startsWith('### ')) {
      flushList();
      elements.push(
        <h4 key={i} className="text-base sm:text-lg font-bold text-gray-900 mt-5 mb-2.5 flex items-center">
          {parseInline(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      flushList();
      elements.push(
        <h3 key={i} className="text-lg sm:text-xl font-bold text-gray-900 mt-6 mb-3.5 flex items-center">
          {parseInline(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      flushList();
      elements.push(
        <h2 key={i} className="text-xl sm:text-2xl font-extrabold text-gray-900 mt-7 mb-4 flex items-center">
          {parseInline(line.slice(2))}
        </h2>
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      const contentText = line.slice(2);
      currentList.push(
        <li key={`li-${i}`} className="text-gray-700 leading-relaxed text-sm sm:text-base">
          {parseInline(contentText)}
        </li>
      );
    } else {
      flushList();
      if (line.trim() === '') {
        elements.push(<div key={i} className="h-2" />);
      } else {
        elements.push(
          <p key={i} className="text-gray-700 my-2 leading-relaxed text-sm sm:text-base">
            {parseInline(line)}
          </p>
        );
      }
    }
  }
  
  flushList();

  return <div className="space-y-1">{elements}</div>;
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [template, setTemplate] = useState("technical");
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [newTemplateName, setNewTemplateName] = useState("");
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isError, setIsError] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editPromptText, setEditPromptText] = useState("");
  const [editNameText, setEditNameText] = useState("");
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Error al copiar al portapapeles:", err);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const selectedFile = e.dataTransfer.files[0];
      
      const MAX_SIZE_MB = 20;
      if (selectedFile.size > MAX_SIZE_MB * 1024 * 1024) {
        setIsError(true);
        setStatusMessage(`Error: El archivo excede el límite de ${MAX_SIZE_MB}MB.`);
        setFile(null);
        return;
      }
      
      const isAudio = selectedFile.type.startsWith('audio/') || /\.(mp3|wav|m4a|mp4)$/i.test(selectedFile.name);
      if (!isAudio) {
        setIsError(true);
        setStatusMessage("Error: Por favor, sube solo archivos de audio (.mp3, .wav, .m4a).");
        setFile(null);
        return;
      }

      setFile(selectedFile);
      setIsError(false);
      setStatusMessage("");
      setResult(null);
    }
  };

  useEffect(() => {
    // Cargar plantillas al iniciar
    const saved = localStorage.getItem('voiceNoteCustomTemplates');
    if (saved) {
      try {
        setCustomTemplates(JSON.parse(saved));
      } catch (e) {
        console.error("Error al cargar plantillas:", e);
      }
    }
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      
      const MAX_SIZE_MB = 20;
      if (selectedFile.size > MAX_SIZE_MB * 1024 * 1024) {
        setIsError(true);
        setStatusMessage(`Error: El archivo excede el límite de ${MAX_SIZE_MB}MB.`);
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      
      const isAudio = selectedFile.type.startsWith('audio/') || /\.(mp3|wav|m4a|mp4)$/i.test(selectedFile.name);
      if (!isAudio) {
        setIsError(true);
        setStatusMessage("Error: Por favor, sube solo archivos de audio (.mp3, .wav, .m4a).");
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      setFile(selectedFile);
      setIsError(false);
      setStatusMessage("");
      setResult(null); // Limpiar resultado anterior
    }
  };

  const handleSaveTemplate = () => {
    if (!newTemplateName.trim() || !customPrompt.trim()) return;
    
    const newTemplate: CustomTemplate = {
      id: `custom_${Date.now()}`,
      name: newTemplateName.trim(),
      prompt: customPrompt.trim(),
    };
    
    const updatedTemplates = [...customTemplates, newTemplate];
    setCustomTemplates(updatedTemplates);
    localStorage.setItem('voiceNoteCustomTemplates', JSON.stringify(updatedTemplates));
    
    setTemplate(newTemplate.id);
    setNewTemplateName("");
    setIsSavingTemplate(false);
    setCustomPrompt(""); // Limpiar el input ya que ahora usamos la plantilla guardada
  };

  const handleDeleteTemplate = (id: string) => {
    const updatedTemplates = customTemplates.filter(t => t.id !== id);
    setCustomTemplates(updatedTemplates);
    localStorage.setItem('voiceNoteCustomTemplates', JSON.stringify(updatedTemplates));
    if (template === id) {
      setTemplate("technical");
    }
  };

  const handleSaveEdit = (id: string) => {
    if (!editNameText.trim() || !editPromptText.trim()) return;
    
    const updatedTemplates = customTemplates.map(t => 
      t.id === id ? { ...t, name: editNameText.trim(), prompt: editPromptText.trim() } : t
    );
    
    setCustomTemplates(updatedTemplates);
    localStorage.setItem('voiceNoteCustomTemplates', JSON.stringify(updatedTemplates));
    setEditingTemplateId(null);
  };

  const handleProcess = async () => {
    if (!file) {
      setIsError(true);
      setStatusMessage("Por favor, selecciona un archivo primero.");
      return;
    }
    
    setIsError(false);
    setIsProcessing(true);
    setStatusMessage("Procesando tu audio con la IA de Gemini...");
    setResult(null);
    
    try {
      // 1. Convertir el archivo a Base64 para enviarlo a Gemini
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
          const dataUrl = reader.result as string;
          resolve(dataUrl.split(',')[1]); 
        };
        reader.onerror = error => reject(error);
      });

      // 2. Inicializar Gemini (asumimos que la API Key está configurada)
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      let promptText = "";
      if (template === "custom") {
        promptText = customPrompt;
      } else if (TEMPLATE_PROMPTS[template]) {
        promptText = TEMPLATE_PROMPTS[template];
      } else {
        const savedTemplate = customTemplates.find(t => t.id === template);
        if (savedTemplate) {
          promptText = savedTemplate.prompt;
        } else {
          promptText = TEMPLATE_PROMPTS.technical;
        }
      }

      if (template === "custom" && !customPrompt.trim()) {
        setStatusMessage("Por favor, escribe tus instrucciones para la plantilla personalizada.");
        setIsProcessing(false);
        return;
      }

      // 3. Llamar al modelo de Gemini
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: {
          parts: [
            { text: promptText },
            {
              inlineData: {
                mimeType: file.type || "audio/mp3",
                data: base64Data,
              }
            }
          ]
        }
      });

      // 4. Mostrar el resultado
      setResult(response.text || "No se generó ningún texto.");
      setStatusMessage("¡Informe generado con éxito!");

    } catch (error) {
      setIsError(true);
      setStatusMessage("Ocurrió un error. Verifica el archivo o intenta de nuevo.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans text-gray-900 overflow-x-hidden">
      <nav className="w-full py-5 px-6 sm:px-12 flex justify-between items-center border-b border-gray-100 bg-white/70 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-padel-dark rounded-xl flex items-center justify-center shadow-lg shadow-gray-900/10">
            <FileAudio className="w-5 h-5 text-padel-volt" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight text-padel-dark leading-none">VOICENOTE AI</h1>
            <span className="text-[10px] font-bold text-gray-400 tracking-widest uppercase">Padel Edition</span>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-padel-volt-light text-padel-volt-hover border border-padel-volt/20 shadow-sm animate-pulse">
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            IA Coach Pro
          </span>
        </div>
      </nav>

      <main className="flex-1 flex flex-col items-center pt-10 sm:pt-16 px-4 sm:px-12 w-full mx-auto pb-10">
        <div className="w-full max-w-2xl text-center space-y-4 mb-10 animate-in fade-in duration-700">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-padel-volt-light/50 text-padel-volt-hover text-xs font-bold mb-1 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-padel-volt animate-ping" />
            Análisis de rendimiento acústico de juego
          </div>
          <h2 className="text-4xl sm:text-5xl font-black tracking-tight text-padel-dark uppercase">
            Analiza tu Juego <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-padel-dark via-gray-700 to-padel-volt-hover bg-clip-text text-transparent">de Pádel con IA</span>
          </h2>
          <p className="text-sm sm:text-base text-gray-500 max-w-md mx-auto leading-relaxed font-medium">
            Sube el audio con tus reflexiones después de la pista. Generaremos un informe estructurado de técnica, errores y mentalidad.
          </p>
        </div>

        <div className="w-full max-w-xl bg-white border border-gray-200/80 rounded-3xl p-6 sm:p-8 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.06)] space-y-8 backdrop-blur-xl bg-white/95">
          <div 
            className="relative group focus-within:ring-2 focus-within:ring-padel-volt focus-within:ring-offset-2 rounded-2xl outline-none"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input type="file" ref={fileInputRef} className="hidden" accept=".mp3,.wav,.m4a" onChange={handleFileChange} />
            <div 
              onClick={() => fileInputRef.current?.click()}
              tabIndex={0}
              className={`w-full h-44 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center space-y-3 cursor-pointer transition-all duration-300 outline-none ${file ? 'border-padel-dark bg-gray-50/50 shadow-sm' : isDragging ? 'border-padel-volt bg-padel-volt-light/30 scale-[1.01]' : 'border-gray-200 bg-gray-50/30 hover:border-padel-volt hover:bg-padel-volt-light/10'}`}
            >
              <div className={`w-12 h-12 bg-white rounded-full border flex items-center justify-center shadow-sm ${file ? 'border-padel-dark text-padel-dark' : 'border-gray-200 text-gray-400'}`}>
                {file ? <FileMusic className="w-5 h-5" /> : <Upload className="w-5 h-5" />}
              </div>
              <div className="text-center px-4">
                {file ? (
                  <>
                    <p className="text-sm font-extrabold text-padel-dark truncate max-w-[280px] mx-auto">{file.name}</p>
                    <p className="text-xs font-bold text-gray-400 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-extrabold text-padel-dark">Haz clic o arrastra tu audio aquí</p>
                    <p className="text-xs font-semibold text-gray-400 mt-1">MP3, M4A o WAV (máx. 20MB)</p>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <label className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">
              <Settings2 className="w-3.5 h-3.5" />
              Selecciona tu Enfoque
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  onClick={() => setTemplate(preset.id)}
                  className={`p-4 border rounded-xl cursor-pointer transition-all ${template === preset.id ? "border-padel-dark bg-padel-dark text-white" : "border-gray-200 bg-white hover:bg-gray-50"}`}
                >
                  <p className="text-xl">{preset.emoji}</p>
                  <p className="text-sm font-bold">{preset.name}</p>
                </div>
              ))}
              {customTemplates.map((ct: CustomTemplate) => (
                <div
                  key={ct.id}
                  className={`p-4 border rounded-xl cursor-pointer transition-all relative group ${template === ct.id ? "border-padel-dark bg-padel-dark text-white" : "border-gray-200 bg-white hover:bg-gray-50"}`}
                >
                  {editingTemplateId === ct.id ? (
                    <div className="space-y-2" onClick={(e: MouseEvent) => e.stopPropagation()}>
                      <input
                        value={editNameText}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setEditNameText(e.target.value)}
                        className="w-full text-xs font-bold border border-gray-300 rounded-lg px-2 py-1 text-gray-800"
                      />
                      <textarea
                        value={editPromptText}
                        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setEditPromptText(e.target.value)}
                        className="w-full text-xs border border-gray-300 rounded-lg px-2 py-1 text-gray-700 h-16 resize-none"
                      />
                      <div className="flex gap-2">
                        <button onClick={() => handleSaveEdit(ct.id)} className="flex items-center gap-1 text-xs font-bold text-green-600 hover:text-green-700">
                          <Save className="w-3 h-3" /> Guardar
                        </button>
                        <button onClick={() => setEditingTemplateId(null)} className="flex items-center gap-1 text-xs font-bold text-gray-400 hover:text-gray-600">
                          <X className="w-3 h-3" /> Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div onClick={() => setTemplate(ct.id)}>
                        <p className="text-xl">✨</p>
                        <p className="text-sm font-bold truncate">{ct.name}</p>
                      </div>
                      <div className="absolute top-2 right-2 hidden group-hover:flex gap-1">
                        <button
                          onClick={(e: MouseEvent) => { e.stopPropagation(); setEditingTemplateId(ct.id); setEditNameText(ct.name); setEditPromptText(ct.prompt); }}
                          className={`p-1 rounded-lg transition-colors ${template === ct.id ? "hover:bg-white/20 text-white" : "hover:bg-gray-100 text-gray-400"}`}
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e: MouseEvent) => { e.stopPropagation(); handleDeleteTemplate(ct.id); }}
                          className={`p-1 rounded-lg transition-colors ${template === ct.id ? "hover:bg-white/20 text-white" : "hover:bg-gray-100 text-red-400"}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            {isSavingTemplate ? (
              <div className="mt-3 space-y-3 p-4 bg-gray-50/50 rounded-xl border border-gray-200/80">
                <input
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="Nombre de la plantilla..."
                  className="w-full bg-white border border-gray-200 text-gray-800 p-3 rounded-xl text-sm font-bold"
                />
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Instrucciones para la IA..."
                  className="w-full bg-white border border-gray-200 text-gray-700 p-3 rounded-xl text-sm h-24 resize-none"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveTemplate}
                    disabled={!newTemplateName.trim() || !customPrompt.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-padel-dark text-white text-xs font-bold rounded-lg disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" /> Guardar plantilla
                  </button>
                  <button
                    onClick={() => { setIsSavingTemplate(false); setNewTemplateName(""); setCustomPrompt(""); }}
                    className="flex items-center gap-1.5 px-4 py-2 border border-gray-200 text-gray-500 text-xs font-bold rounded-lg hover:bg-gray-50"
                  >
                    <X className="w-3.5 h-3.5" /> Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setIsSavingTemplate(true)}
                className="flex items-center gap-2 text-xs font-bold text-gray-400 hover:text-padel-dark transition-colors mt-1"
              >
                <Plus className="w-3.5 h-3.5" /> Nueva plantilla personalizada
              </button>
            )}
          </div>

          <button 
            disabled={!file || isProcessing}
            onClick={handleProcess}
            className="w-full bg-padel-dark text-white font-extrabold py-4 rounded-xl shadow-lg disabled:opacity-50"
          >
            {isProcessing ? "Analizando audio con IA..." : "Generar Análisis Técnico"}
          </button>
          
          {statusMessage && <p className="text-xs text-center font-bold tracking-wide">{statusMessage}</p>}
        </div>

        {result && (
          <div className="w-full max-w-2xl mt-10 p-8 bg-white border border-gray-200/80 rounded-3xl shadow-lg">
            <MarkdownRenderer content={result} />
          </div>
        )}
      </main>
    </div>
  );
}

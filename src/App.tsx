/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from "@google/genai";
import { FileAudio, Settings2, Upload, FileMusic, CheckCircle2, Trash2, Edit2, X, Save } from "lucide-react";
import { useState, useRef, ChangeEvent, useEffect } from "react";

const TEMPLATE_PROMPTS: Record<string, string> = {
  transcript: "Por favor, transcribe este archivo de audio con la mayor precisión posible. No agregues nada más, solo la transcripción literal del audio.",
  technical: "Actúa como un entrenador experto de pádel. Analiza este audio de mi clase o partido y proporciona un resumen estructurado enfocado en: 1) Golpes trabajados (derecha, revés, voleas, bandeja, víbora, remate), 2) Posicionamiento en pista y táctica, y 3) Correcciones técnicas clave. Usa un tono motivador pero exigente.",
  action_plan: "Actúa como un coach de pádel de alto rendimiento. Escucha este audio y extrae una lista clara y accionable de: 1) Los 3 principales errores a corregir (puntos débiles), 2) Ejercicios o 'deberes' para enfocar en el próximo peloteo o partido.",
  mental: "Actúa como un psicólogo deportivo de pádel. Resume este audio destacando las sensaciones en pista, el nivel de confianza, la frustración, la compenetración con el compañero y el estado mental general."
};

interface CustomTemplate {
  id: string;
  name: string;
  prompt: string;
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      console.error("Error al procesar el audio:", error);
      setIsError(true);
      setStatusMessage("Ocurrió un error. Verifica que el archivo sea menor a 20MB o intenta de nuevo.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col font-sans text-gray-900 overflow-hidden">
      {/* Header */}
      <nav className="w-full py-8 px-6 sm:px-12 flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-black rounded-lg flex items-center justify-center">
            <FileAudio className="w-4 h-4 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight uppercase">VoiceNote AI</h1>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center pt-10 sm:pt-20 px-4 sm:px-12 w-full mx-auto">
        <div className="w-full max-w-xl text-center space-y-4 mb-10">
          <h2 className="text-4xl font-extrabold tracking-tight text-gray-900">Analiza tu Juego de Pádel</h2>
          <p className="text-lg text-gray-500">Graba un audio tras tu clase o partido. Extraeré tus puntos de mejora, técnica y estado mental.</p>
        </div>

        <div className="w-full max-w-md bg-white border border-gray-200 rounded-3xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
          
          {/* Upload Area */}
          <div className="relative group">
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".mp3,.wav,.m4a" 
              onChange={handleFileChange} 
            />
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={`w-full h-48 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center space-y-3 cursor-pointer transition-colors duration-300 ${file ? 'border-black bg-gray-50' : 'border-gray-200 bg-gray-50 hover:border-black'}`}
            >
              <div className="w-12 h-12 bg-white rounded-full border border-gray-200 flex items-center justify-center shadow-sm">
                {file ? (
                  <FileMusic className="w-5 h-5 text-black" />
                ) : (
                  <Upload className="w-5 h-5 text-gray-400 group-hover:text-black transition-colors" />
                )}
              </div>
              <div className="text-center px-4">
                {file ? (
                  <>
                    <p className="text-sm font-medium text-black truncate w-full">{file.name}</p>
                    <p className="text-xs text-gray-500 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium">Haz clic aquí para subir un audio</p>
                    <p className="text-xs text-gray-400 mt-1">MP3, M4A, WAV (máx 20MB)</p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Template Selection */}
          <div className="space-y-2">
            <label htmlFor="template" className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">
              <Settings2 className="w-3 h-3" />
              Plantilla de Procesamiento
            </label>
            <div className="relative">
              <select
                id="template"
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="w-full appearance-none bg-white border border-gray-200 text-gray-700 py-4 px-5 pr-8 rounded-xl leading-tight focus:outline-none focus:border-black text-sm cursor-pointer transition-colors"
              >
                <option value="technical">🎾 Resumen Técnico (Golpes y Táctica)</option>
                <option value="action_plan">🎯 Puntos de Mejora y Tareas</option>
                <option value="mental">🧠 Diario de Sensaciones (Psicología)</option>
                <option value="transcript">📝 Solo Transcripción</option>
                
                {customTemplates.length > 0 && (
                  <optgroup label="── Plantillas Guardadas ──">
                    {customTemplates.map(t => (
                      <option key={t.id} value={t.id}>💾 {t.name}</option>
                    ))}
                  </optgroup>
                )}

                <option value="custom">✏️ Crear Plantilla Personalizada</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-400">
                <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                  <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/>
                </svg>
              </div>
            </div>
            
            {/* Custom Prompt Textarea */}
            {template === "custom" && (
              <div className="mt-3 space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Ej. Resume mis errores con la bandeja hoy y dame 3 consejos mecánicos para que no se me quede en la red..."
                  className="w-full bg-white border border-gray-200 text-gray-700 p-4 rounded-xl focus:outline-none focus:border-black text-sm resize-none h-28 transition-colors"
                />
                
                {customPrompt.trim() && (
                  <div className="bg-gray-50 border border-gray-200 p-3 rounded-xl">
                    {!isSavingTemplate ? (
                      <button 
                        onClick={() => setIsSavingTemplate(true)}
                        className="text-xs font-semibold text-gray-600 hover:text-black flex items-center gap-1.5 transition-colors"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        Guardar esta plantilla para el futuro
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newTemplateName}
                          onChange={(e) => setNewTemplateName(e.target.value)}
                          placeholder="Nombre (ej. Mis Tweets)"
                          className="flex-1 bg-white border border-gray-200 text-gray-700 py-2 px-3 rounded-lg text-xs focus:outline-none focus:border-black transition-colors"
                          autoFocus
                        />
                        <button 
                          onClick={handleSaveTemplate}
                          disabled={!newTemplateName.trim()}
                          className="px-3 py-2 bg-black text-white text-xs font-bold rounded-lg disabled:opacity-50 transition-colors hover:bg-gray-800"
                        >
                          Guardar
                        </button>
                        <button 
                          onClick={() => {
                            setIsSavingTemplate(false);
                            setNewTemplateName("");
                          }}
                          className="px-3 py-2 bg-gray-200 text-gray-700 text-xs font-bold rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            
            {/* Show Selected Saved Template Details */}
            {customTemplates.find(t => t.id === template) && (
              <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded-xl relative group animate-in fade-in slide-in-from-top-2">
                {editingTemplateId === template ? (
                  <div className="space-y-3">
                    <input 
                      type="text" 
                      value={editNameText} 
                      onChange={(e) => setEditNameText(e.target.value)}
                      className="w-full bg-white border border-gray-300 text-gray-800 py-2 px-3 rounded-lg text-sm font-bold focus:outline-none focus:border-black transition-colors"
                      placeholder="Nombre de la plantilla"
                    />
                    <textarea 
                      value={editPromptText} 
                      onChange={(e) => setEditPromptText(e.target.value)}
                      className="w-full bg-white border border-gray-300 text-gray-700 p-3 rounded-lg text-sm resize-none h-24 focus:outline-none focus:border-black transition-colors"
                      placeholder="Instrucciones de la plantilla..."
                    />
                    <div className="flex justify-end gap-2">
                      <button 
                        onClick={() => setEditingTemplateId(null)}
                        className="px-3 py-1.5 bg-gray-200 text-gray-700 text-xs font-bold rounded-lg hover:bg-gray-300 transition-colors flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Cancelar
                      </button>
                      <button 
                        onClick={() => handleSaveEdit(template)}
                        disabled={!editNameText.trim() || !editPromptText.trim()}
                        className="px-3 py-1.5 bg-black text-white text-xs font-bold rounded-lg disabled:opacity-50 hover:bg-gray-800 transition-colors flex items-center gap-1"
                      >
                        <Save className="w-3.5 h-3.5" /> Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-gray-500 mb-1.5 font-bold uppercase tracking-widest">Instrucciones de la plantilla:</p>
                    <p className="text-sm text-gray-700 italic">"{customTemplates.find(t => t.id === template)?.prompt}"</p>
                    
                    <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                      <button 
                        onClick={() => {
                          const t = customTemplates.find(t => t.id === template);
                          if (t) {
                            setEditNameText(t.name);
                            setEditPromptText(t.prompt);
                            setEditingTemplateId(t.id);
                          }
                        }}
                        className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 hover:text-black shadow-sm transition-colors"
                        title="Editar plantilla"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteTemplate(template)}
                        className="p-1.5 bg-white border border-gray-200 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-600 shadow-sm transition-colors"
                        title="Eliminar plantilla"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Action Button */}
          <div className="space-y-3">
            <button 
              disabled={!file || isProcessing}
              onClick={handleProcess}
              className="w-full bg-black text-white font-bold py-4 rounded-xl shadow-lg hover:bg-gray-800 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isProcessing && (
                <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              )}
              {isProcessing ? "Escuchando y analizando..." : "Generar Informe"}
            </button>
            
            {statusMessage && (
              <p className={`text-sm text-center font-medium ${isError ? 'text-red-600' : (result ? 'text-green-600' : 'text-gray-500 animate-pulse')}`}>
                {statusMessage}
              </p>
            )}
          </div>
        </div>

        {/* Results Section */}
        {result && (
          <div className="w-full max-w-2xl mt-8 mb-20 bg-white border border-gray-200 rounded-3xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center gap-2 mb-6 pb-4 border-b border-gray-100">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              <h3 className="text-lg font-bold">Tu Informe Generado</h3>
            </div>
            <div className="prose prose-neutral max-w-none">
              <div className="whitespace-pre-wrap text-gray-700 leading-relaxed text-sm sm:text-base">
                {result}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

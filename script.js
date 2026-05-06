document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const inputText = document.getElementById('inputText');
    const inputCount = document.getElementById('inputCount');
    const outputArea = document.getElementById('outputArea');
    const clearBtn = document.getElementById('clearBtn');
    const copyBtn = document.getElementById('copyBtn');
    const actionButtons = document.querySelectorAll('.action-btn');
    const loadingIndicator = document.getElementById('loadingIndicator');
    
    // Modal Elements
    const settingsModal = document.getElementById('settingsModal');
    const settingsBtn = document.getElementById('settingsBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const apiKeyInput = document.getElementById('apiKeyInput');
    const saveSettingsBtn = document.getElementById('saveSettingsBtn');
    const toggleVisibilityBtn = document.getElementById('toggleVisibilityBtn');
    
    // Toast Element
    const toast = document.getElementById('toast');

    // Prompts Configuration
    const prompts = {
        improve: "Reescreva o texto a seguir para torná-lo mais claro, conciso, profissional e bem escrito, corrigindo qualquer erro gramatical. Ideal para ambiente corporativo. Retorne APENAS o texto modificado.",
        formal: "Reescreva o texto a seguir tornando-o extremamente formal, respeitoso e adequado para comunicações de alto nível executivo (diretoria, clientes importantes). Retorne APENAS o texto modificado.",
        friendly: "Reescreva o texto a seguir com um tom mais amigável, empático, colaborativo e positivo, mas ainda mantendo o profissionalismo adequado ao ambiente de trabalho. Retorne APENAS o texto modificado.",
        summarize: "Faça um resumo conciso do texto a seguir, destacando os pontos principais de forma direta e profissional. Use tópicos se necessário. Retorne APENAS o texto modificado.",
        grammar: "Apenas corrija os erros gramaticais, de concordância e de ortografia do texto a seguir, mantendo a estrutura, o tom e as palavras originais o máximo possível. Retorne APENAS o texto modificado."
    };

    // --- Word Count ---
    inputText.addEventListener('input', () => {
        const text = inputText.value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        inputCount.textContent = `${words} palavra${words !== 1 ? 's' : ''}`;
    });

    // --- Clear Button ---
    clearBtn.addEventListener('click', () => {
        inputText.value = '';
        inputCount.textContent = '0 palavras';
        inputText.focus();
    });

    // --- Copy Button ---
    copyBtn.addEventListener('click', () => {
        if (outputArea.classList.contains('placeholder-state')) return;
        
        const textToCopy = outputArea.innerText;
        navigator.clipboard.writeText(textToCopy).then(() => {
            showToast('Texto copiado para a área de transferência!');
        }).catch(err => {
            console.error('Erro ao copiar: ', err);
            showToast('Erro ao copiar texto.', true);
        });
    });

    function showToast(message, isError = false) {
        const toastMsg = document.getElementById('toastMessage');
        const toastIcon = toast.querySelector('i');
        
        toastMsg.textContent = message;
        
        if (isError) {
            toast.style.backgroundColor = 'var(--danger-color)';
            toastIcon.className = 'ri-error-warning-fill';
            toast.style.boxShadow = '0 4px 15px rgba(239, 68, 68, 0.4)';
        } else {
            toast.style.backgroundColor = 'var(--success-color)';
            toastIcon.className = 'ri-checkbox-circle-fill';
            toast.style.boxShadow = '0 4px 15px rgba(16, 185, 129, 0.4)';
        }

        toast.classList.remove('hidden');
        setTimeout(() => {
            toast.classList.add('hidden');
        }, 3000);
    }

    // --- Modal Logic ---
    function openModal() {
        settingsModal.classList.remove('hidden');
        const savedKey = localStorage.getItem('gemini_api_key');
        if (savedKey) {
            apiKeyInput.value = savedKey;
        }
    }

    function closeModal() {
        settingsModal.classList.add('hidden');
    }

    settingsBtn.addEventListener('click', openModal);
    closeModalBtn.addEventListener('click', closeModal);
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeModal();
    });

    toggleVisibilityBtn.addEventListener('click', () => {
        if (apiKeyInput.type === 'password') {
            apiKeyInput.type = 'text';
            toggleVisibilityBtn.innerHTML = '<i class="ri-eye-off-line"></i>';
        } else {
            apiKeyInput.type = 'password';
            toggleVisibilityBtn.innerHTML = '<i class="ri-eye-line"></i>';
        }
    });

    saveSettingsBtn.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            localStorage.setItem('gemini_api_key', key);
            showToast('Configurações salvas com sucesso!');
            closeModal();
        } else {
            alert('Por favor, insira uma chave de API válida.');
        }
    });

    // --- Check API Key on Load ---
    if (!localStorage.getItem('gemini_api_key')) {
        setTimeout(openModal, 1000);
    }

    // --- AI Integration ---
    actionButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.getAttribute('data-action');
            processText(action);
        });
    });

    async function processText(action) {
        const text = inputText.value.trim();
        if (!text) {
            showToast('Por favor, insira um texto primeiro.', true);
            inputText.focus();
            return;
        }

        const apiKey = localStorage.getItem('gemini_api_key');
        if (!apiKey) {
            openModal();
            showToast('Você precisa configurar sua API Key primeiro.', true);
            return;
        }

        const systemPrompt = prompts[action];
        const fullPrompt = `${systemPrompt}\n\nTexto original:\n"""\n${text}\n"""`;

        setLoadingState(true);

        try {
            // Descobrir o melhor modelo disponível dinamicamente
            let modelName = localStorage.getItem('gemini_model_name');
            if (!modelName) {
                const modelsResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
                if (!modelsResponse.ok) {
                    throw new Error('Falha ao validar a API Key ou obter a lista de modelos.');
                }
                const modelsData = await modelsResponse.json();
                // Procurar modelos que suportam generateContent
                const validModels = (modelsData.models || []).filter(m => 
                    m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent') && m.name.includes('gemini')
                );
                
                // Priorizar os modelos 'flash' mais recentes, depois 'pro'
                const flashModel = validModels.find(m => m.name.includes('flash') && !m.name.includes('vision'));
                const proModel = validModels.find(m => m.name.includes('pro') && !m.name.includes('vision'));
                const fallbackModel = validModels[0];
                
                const selectedModel = flashModel || proModel || fallbackModel;
                
                if (selectedModel) {
                    modelName = selectedModel.name.replace('models/', '');
                    localStorage.setItem('gemini_model_name', modelName);
                } else {
                    throw new Error('Sua API Key não tem acesso a nenhum modelo Gemini de texto compatível.');
                }
            }

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: fullPrompt
                        }]
                    }],
                    generationConfig: {
                        temperature: 0.3,
                    }
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error?.message || 'Erro na requisição à API');
            }

            const data = await response.json();
            
            if (data.candidates && data.candidates[0].content.parts[0].text) {
                let resultText = data.candidates[0].content.parts[0].text;
                // Remove potential markdown blocks if AI returns them
                resultText = resultText.replace(/^```[a-z]*\n/gm, '').replace(/```$/gm, '').trim();
                
                renderOutput(resultText);
            } else {
                throw new Error('Resposta inválida da API');
            }

        } catch (error) {
            console.error('API Error:', error);
            showToast(error.message, true);
            renderOutput(`Ocorreu um erro ao processar seu texto: ${error.message}. Verifique sua API Key (certifique-se de não copiar espaços em branco) e sua conexão.`, true);
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            loadingIndicator.classList.remove('hidden');
        } else {
            loadingIndicator.classList.add('hidden');
        }
    }

    function renderOutput(text, isError = false) {
        outputArea.classList.remove('placeholder-state');
        if (isError) {
            outputArea.innerHTML = `<div style="color: var(--danger-color); display:flex; align-items:center; gap:0.5rem;"><i class="ri-error-warning-line"></i> ${text}</div>`;
        } else {
            // Convert simple newlines to HTML breaks for display
            const formattedText = text.replace(/\n/g, '<br>');
            outputArea.innerHTML = `<div>${formattedText}</div>`;
            // Keep the clean text for copying
            outputArea.innerText = text; 
        }
    }
});

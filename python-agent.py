# python-agent.py (تحديث لدعم Qwen)
import sys
import json
import asyncio
from transformers import AutoTokenizer, AutoModelForCausalLM
import torch

class PythonAgent:
    def __init__(self):
        self.models = {}
        self.tokenizers = {}
        print("🐍 Python Agent Started")
        
    async def load_model(self, model_name):
        """تحميل نموذج محلي"""
        try:
            print(f"🚀 Loading model: {model_name}")
            
            # تحديد اسم النموذج على HuggingFace
            if model_name == "qwen":
                hf_name = "Qwen/Qwen2.5-1.5B-Instruct"
            elif model_name == "phi3":
                hf_name = "microsoft/Phi-3-mini-4k-instruct"
            elif model_name == "tinyllama":
                hf_name = "TinyLlama/TinyLlama-1.1B-Chat-v1.0"
            else:
                return {"error": f"Unknown model: {model_name}"}
            
            # تحميل الـ tokenizer
            tokenizer = AutoTokenizer.from_pretrained(
                hf_name,
                trust_remote_code=True  # مهم لـ Qwen
            )
            
            # تحميل النموذج
            model = AutoModelForCausalLM.from_pretrained(
                hf_name,
                torch_dtype=torch.float32,  # float32 علشان يشتغل على CPU
                low_cpu_mem_usage=True,
                trust_remote_code=True  # مهم لـ Qwen
            )
            
            # تخزين النموذج
            self.models[model_name] = model
            self.tokenizers[model_name] = tokenizer
            
            print(f"✅ Model {model_name} loaded successfully")
            return {"status": "success", "model": model_name}
            
        except Exception as e:
            print(f"❌ Error loading model {model_name}: {e}")
            return {"error": str(e), "model": model_name}
    
    async def chat_local(self, task):
        """الدردشة مع نموذج محلي"""
        try:
            model_name = task.get("model", "qwen")  # Default: Qwen
            messages = task.get("messages", [])
            max_tokens = task.get("maxTokens", 512)
            temperature = task.get("temperature", 0.7)
            
            # لو النموذج مش محمل، نحمّله الأول
            if model_name not in self.models:
                load_result = await self.load_model(model_name)
                if "error" in load_result:
                    return load_result
            
            model = self.models[model_name]
            tokenizer = self.tokenizers[model_name]
            
            # تحويل الرسائل لـ prompt (لـ Qwen)
            prompt = tokenizer.apply_chat_template(
                messages,
                tokenize=False,
                add_generation_prompt=True
            )
            
            # تحضير الإدخال
            inputs = tokenizer(
                prompt,
                return_tensors="pt",
                truncation=True,
                max_length=2048
            )
            
            # توليد الرد
            with torch.no_grad():
                outputs = model.generate(
                    **inputs,
                    max_new_tokens=max_tokens,
                    temperature=temperature,
                    do_sample=True,
                    pad_token_id=tokenizer.eos_token_id
                )
            
            # استخراج الرد
            response = tokenizer.decode(outputs[0], skip_special_tokens=True)
            
            # إزالة الـ prompt من الرد
            response_text = response[len(prompt):].strip()
            
            return {
                "content": response_text,
                "model": model_name,
                "status": "success"
            }
            
        except Exception as e:
            print(f"❌ Error in chat_local: {e}")
            return {
                "error": str(e),
                "status": "error"
            }
    
    async def execute_task(self, task):
        """تنفيذ مهمة محددة"""
        action = task.get("action", "")
        print(f"🐍 Executing Python task: {action}")
        
        if action == "chat_local":
            return await self.chat_local(task)
        elif action == "load_model":
            return await self.load_model(task.get("model_name", "qwen"))
        else:
            return {
                "error": f"Unknown action: {action}",
                "status": "error"
            }
    
    def close(self):
        """إغلاق النماذج"""
        self.models.clear()
        self.tokenizers.clear()
        print("🔒 Python agent closed")

# دالة للتعامل مع الاتصال من Electron
async def handle_electron_request():
    agent = PythonAgent()
    
    try:
        for line in sys.stdin:
            try:
                task = json.loads(line.strip())
                result = await agent.execute_task(task)
                print(json.dumps(result))
                sys.stdout.flush()
            except json.JSONDecodeError:
                error_result = {"error": "Invalid JSON", "status": "error"}
                print(json.dumps(error_result))
                sys.stdout.flush()
            except Exception as e:
                error_result = {"error": str(e), "status": "error"}
                print(json.dumps(error_result))
                sys.stdout.flush()
    except KeyboardInterrupt:
        print("👋 Python agent shutting down...")
    finally:
        agent.close()

if __name__ == "__main__":
    print("🐍 Python Agent Started")
    asyncio.run(handle_electron_request())
import unittest
import json
from article import ArticleText, validate_draft, compose, validate_tool_draft, parse_draft, validated_generation
class ArticleTests(unittest.TestCase):
    def setUp(self):
        self.body="The company announced a new model for public research and local experimentation. The model accepts images and text and the announcement describes several supported tools. The authors explain that real-world performance still needs independent testing."
        self.draft={"title":"Un modelo para la investigación y el trabajo local",
          "summary":"La compañía presenta un modelo que admite texto e imágenes y que está pensado para la investigación pública. El anuncio describe herramientas compatibles para explorar sus posibilidades.",
          "impact":"La novedad puede facilitar el trabajo con información visual, aunque las personas deben evaluar la precisión y las limitaciones antes de utilizarlo.",
          "sections":[{"heading":"Qué se anunció","text":"La presentación describe un sistema que procesa entradas de texto e imágenes y que se puede estudiar con distintas herramientas. La empresa orienta el lanzamiento a la investigación y la experimentación local."},{"heading":"Qué falta comprobar","text":"El artículo reconoce la necesidad de realizar pruebas independientes del comportamiento en situaciones reales. Esto significa que los resultados comunicados deben interpretarse como información de sus autores y no como una garantía."}],
          "evidence":["The company announced a new model for public research and local experimentation","The authors explain that real-world performance still needs independent testing"]}
    def test_extract(self):
        p=ArticleText();p.feed("<nav><p>"+self.body+"</p></nav><h1>Test</h1><p>"+self.body+"</p><footer><p>"+self.body+"</p></footer>")
        self.assertEqual(p.body(),self.body)
    def test_valid(self):
        self.assertEqual(validate_draft(self.draft,self.body)["title"],self.draft["title"])
    def test_bad_evidence(self):
        self.draft["evidence"][0]="This sentence is absent from the article entirely."
        with self.assertRaises(ValueError):validate_draft(self.draft,self.body)
    def test_number(self):
        self.draft["summary"]+=" Ofrece 999 opciones."
        with self.assertRaises(ValueError):validate_draft(self.draft,self.body)
    def test_no_body(self):
        with self.assertRaises(ValueError):compose({"title":"Test","sourceName":"Test"},"Short")
    def test_tool_guide(self):
        draft={"summary":"La herramienta permite organizar el trabajo de los agentes y preparar flujos para la investigación y las tareas locales.",
        "useCase":"Sirve para revisar los resultados de una tarea con un agente y preparar una prueba de funcionamiento.",
        "requirements":"Preparar el entorno local y consultar las dependencias del proyecto.",
        "caution":"Revisar los permisos de las herramientas y comprobar los resultados antes de trabajar con datos reales.",
        "steps":["Consultar el README y revisar las instrucciones de configuración.","Preparar un entorno de prueba para la investigación local.","Comprobar los resultados del agente con una revisión independiente."],
        "evidence":["The company announced a new model for public research and local experimentation","The authors explain that real-world performance still needs independent testing"]}
        self.assertEqual(validate_tool_draft(draft,self.body)["steps"],draft["steps"])
        draft["evidence"][0]="This is a fabricated quote not in the source."
        with self.assertRaises(ValueError):validate_tool_draft(draft,self.body)
    def test_repair_revalidates(self):
        calls=[]
        responses=iter([json.dumps({**self.draft,"sections":[]}),json.dumps(self.draft)])
        def generate(messages):
            calls.append(messages)
            return next(responses)
        result=validated_generation([{"role":"system","content":"editor"}],generate,validate_draft,self.body)
        self.assertEqual(result["title"],self.draft["title"])
        self.assertEqual(len(calls),2)
        self.assertIn("Missing article sections",calls[-1][-1]["content"])
    def test_repair_does_not_bypass_validation(self):
        calls=[]
        def generate(messages):
            calls.append(messages)
            return "{}"
        with self.assertRaises(ValueError):validated_generation([],generate,validate_draft,self.body)
        self.assertEqual(len(calls),2)
        calls.clear()
        with self.assertRaises(ValueError):validated_generation([],generate,validate_draft,self.body,repair=False)
        self.assertEqual(len(calls),1)
    def test_fenced_json(self):
        self.assertEqual(parse_draft("\x60\x60\x60json\n{\"ok\":true}\n\x60\x60\x60"),{"ok":True})
if __name__=="__main__":unittest.main()

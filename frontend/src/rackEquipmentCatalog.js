// Catálogo extensível de famílias para documentação visual de racks.
// Os perfis são modelos de configuração, não desenhos certificados de part numbers.
// Nenhuma porta é pré-criada: o operador cadastra rótulos conforme o equipamento instalado.
export const RACK_EQUIPMENT_CATALOG = [
 { id:'dio', label:'DIO', family:'Distribuição óptica', profileStatus:'template', views:['FRONT','REAR'], notes:'Bandejas, adaptadores e capacidade dependem do modelo instalado.' },
 { id:'huawei-s6730', label:'Huawei S6730', family:'Switch', profileStatus:'template', views:['FRONT','REAR'], notes:'Selecionar part number exato antes de definir portas, fontes e slots.' },
 { id:'olt-huawei-ma5800-x7', label:'Huawei SmartAX MA5800-X7', family:'OLT', manufacturer:'Huawei', modelFamily:'SmartAX MA5800-X7', profileStatus:'template', views:['FRONT','REAR'], notes:'Chassi 6U; 7 slots de serviço, 2 slots de controle (8 e 9), slots de alimentação 10 e 11. Confirmar placas instaladas antes de representar portas PON e uplinks.' },
 { id:'olt-huawei', label:'OLT Huawei', family:'OLT', profileStatus:'template', views:['FRONT','REAR'], notes:'Portas PON/uplink variam conforme chassi e placas.' },
 { id:'olt-zte', label:'OLT ZTE', family:'OLT', profileStatus:'template', views:['FRONT','REAR'], notes:'Portas PON/uplink variam conforme chassi e placas.' },
 { id:'olt-zte-c320', label:'ZTE C320', family:'OLT', manufacturer:'ZTE', modelFamily:'C320', profileStatus:'template', views:['FRONT','REAR'], notes:'Perfil específico configurável. Confirmar revisão de chassi, placas de serviço, controle e alimentação antes de desenhar slots e portas.' },
 { id:'olt-zte-c350', label:'ZTE C350', family:'OLT', manufacturer:'ZTE', modelFamily:'C350', profileStatus:'template', views:['FRONT','REAR'], notes:'Perfil específico configurável. Confirmar revisão de chassi, placas de serviço, controle e alimentação antes de desenhar slots e portas.' },
 { id:'olt-fiberhome', label:'OLT FiberHome', family:'OLT', manufacturer:'FiberHome', profileStatus:'template', views:['FRONT','REAR'], notes:'Modelo exato ainda não informado. Não presumir slots, placas ou quantidade de portas.' },
 { id:'huawei-ne20', label:'Huawei NE20', family:'Roteador', profileStatus:'template', views:['FRONT','REAR'], notes:'Interfaces e módulos dependem da variante/part number.' },
 { id:'cisco-asr1002-x', label:'Cisco ASR 1002-X', family:'Roteador', manufacturer:'Cisco', modelFamily:'ASR 1000 Series', profileStatus:'template', views:['FRONT','REAR'], notes:'Confirmar configuração de ESP, NIMs, fontes e interfaces antes de validar o painel.' },
 { id:'huawei-ne40', label:'Huawei NE40', family:'Roteador', profileStatus:'template', views:['FRONT','REAR'], notes:'Interfaces e módulos dependem da variante/part number.' },
 { id:'mikrotik-ccr2116', label:'MikroTik CCR2116-12G-4S+', family:'Roteador', manufacturer:'MikroTik', modelFamily:'CCR2116-12G-4S+', profileStatus:'template', views:['FRONT','REAR'], notes:'Modelo identificado; confirmar revisão e layout do painel físico antes de validar detalhes visuais.' },
 { id:'mikrotik-ccr', label:'MikroTik CCR', family:'Roteador', profileStatus:'template', views:['FRONT','REAR'], notes:'Portas e layout devem seguir o modelo CCR exato.' },
 { id:'a10', label:'A10', family:'ADC / segurança', profileStatus:'template', views:['FRONT','REAR'], notes:'Interfaces e fontes dependem do appliance.' },
 { id:'dell-server', label:'Servidor Dell', family:'Servidor', profileStatus:'template', views:['FRONT','REAR'], notes:'Frente/traseira variam por PowerEdge e configuração.' },
 { id:'patch-panel', label:'Patch panel', family:'Cabeamento', profileStatus:'template', views:['FRONT','REAR'], notes:'Cadastrar identificação física das posições.' },
 { id:'media-converter', label:'Conversor óptico', family:'Conversor', profileStatus:'template', views:['FRONT','REAR'], notes:'Cadastrar portas conforme o equipamento.' },
 { id:'custom', label:'Outro / personalizado', family:'Personalizado', profileStatus:'custom', views:['FRONT','REAR'], notes:'Desenho esquemático configurável pelo operador.' }
];

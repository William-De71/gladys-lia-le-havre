# LiA Le Havre

## Presentación

Esta integración lleva **LiA** a Gladys: los tranvías A y B, los autobuses y el funicular de la Côte de Le Havre Seine Métropole. Da las **próximas salidas, corregidas en tiempo real, con su retraso**, en las paradas que elijas (tres en el formulario, hasta 10 más con un botón), filtradas por línea y dirección. También sigue el **tráfico** de hasta seis líneas (normal, aviso de tráfico, alterado, muy alterado), según las alertas de LiA: desvíos, paradas sin servicio, obras, horarios especiales. Cada parada y cada línea se convierte en un dispositivo para mostrar en un panel y usar en escenas.

Los datos proceden de los **datos abiertos oficiales de LiA** (`opendata.transports-lia.fr`, referenciado en `transport.data.gouv.fr`), con licencia ODbL: sin cuenta ni clave. El **horario** (GTFS) se descarga una vez al día si ha cambiado, y la integración lo guarda. El **tiempo real** (GTFS-RT) de toda la red se lee en **una sola petición para todas las paradas seguidas**, cada minuto por defecto (cada 10 minutos mientras ninguna parada anuncia nada en la próxima media hora, de noche). Las alertas se leen cada 5 minutos.

LiA sigue sus tranvías y autobuses unas **dos horas antes**: se dan la hora estimada y el retraso de esas salidas. Más allá, es el **horario teórico**, marcado «(teórico)». Se indican los **viajes suprimidos** y las **paradas sin servicio**.

Es una integración **cloud**: solo contacta con `opendata.transports-lia.fr`, el portal de datos abiertos de LiA (horario, tiempo real y alertas). Nada más sale de tu red.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Nada más: los datos abiertos de LiA no piden ni cuenta ni clave.

## Configuración

| Campo                   | Qué escribir                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Parada 1, 2, 3          | El nombre de la parada tal como aparece en ella («Gares», «Hôtel de Ville») o el identificador de un andén («3959»). |
| Línea                   | Solo esta línea: «A», «tram A», «C2», «9», «funiculaire». Vacío: todas las líneas de la parada.                      |
| Dirección               | Solo los destinos que contienen estas palabras: «Grand Hameau», «La Plage \| Pré Fleuri». Vacío: ambos.              |
| Líneas seguidas         | Las líneas cuyo tráfico sigues, hasta seis: «A, B, C2, FUNI».                                                        |
| Lectura del tiempo real | Cada 30 segundos, cada minuto, cada 2 minutos o cada 5 minutos.                                                      |
| Idioma de los textos    | Nombres de los dispositivos, resúmenes y salidas de las escenas. Paradas y avisos siguen en francés.                 |

Una parada reúne los andenes de un mismo nombre en un mismo lugar: «Gares» reúne los 14 andenes de los tranvías y autobuses de la estación. Si el mismo nombre existe en varios lugares («Mairie», «Centre», «Eglise»), son varias paradas: escribe entonces el identificador de uno de sus andenes. El botón **Buscar una parada** da las paradas que contienen algunas palabras, con los identificadores de sus andenes y sus líneas («Mairie [3428, 3429] → 10»). Bastan algunas palabras cuando una sola parada las contiene («hotel ville»). **Probar la conexión** vuelve a pedir el horario y lee al momento cada parada y cada línea.

Una línea se escribe como en el vehículo: «A», «B», «C1» a «C8», «9», «21»… «tram A» también funciona; el funicular es «FUNI» («funiculaire» también funciona).

Más paradas que las tres del formulario (casa, trabajo, colegio…): **Añadir una parada** toma los mismos tres campos — parada, línea, dirección — y sigue hasta 10 paradas más. **Listar las paradas** muestra todas las paradas seguidas, numeradas; **Quitar una parada** toma ese número (o el nombre). Las paradas añadidas se guardan en la configuración de Gladys, y por tanto en sus copias de seguridad.

## Uso

### Dispositivos

En la pestaña **Descubrir**, crea los dispositivos que quieras:

- **LiA \<parada\>**: la próxima salida en texto («A → GRAND HAMEAU · 3 min (+2 min de retraso)»), la espera de la próxima salida y de la siguiente (minutos), y el retraso de la próxima (minutos, publicado solo cuando se sigue en tiempo real);
- **LiA tranvía A**, **LiA línea C2**, **LiA funicular**…: el tráfico en texto («Tráfico alterado: Travaux rue de Paris - Ligne C2») y el número de avisos de tráfico en curso.

Los destinos van en mayúsculas, como LiA los escribe en sus pantallas; el funicular, publicado sin destino, muestra su última parada («Pl. Thiers»). De noche, sin salidas en las próximas tres horas, el dispositivo da la primera salida de la mañana.

### Tráfico

LiA publica **alertas**: un título, un texto, las líneas o paradas afectadas y sus periodos. El estado de una línea viene de su alerta más grave en curso: **muy alterado** para una interrupción o un cierre, **alterado** para un desvío, paradas sin servicio o retrasos, **aviso de tráfico** si no; **normal** sin alerta. Una alerta sobre un andén cuenta para las líneas de ese andén. Una alerta que empieza en los próximos tres días se muestra «próximamente». Los mensajes para toda la red, que no nombran ni línea ni parada («Je monte, je valide», encuestas de satisfacción), no cambian ninguna línea y no se muestran. El código que LiA pone delante del título («C10») se quita.

### Widgets del panel

![El widget de salidas LiA en Gares y el widget de tráfico LiA de los tranvías, del funicular y de líneas de autobús (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-lia-le-havre/main/docs/assets/widgets.es.png)

- **Salidas LiA**: las próximas salidas de una parada, en compacto. Una fila por línea y destino, con sus dos próximas salidas, cada una con su unidad («2 min · 12 min»; la hora a partir de una hora de espera: «23:55 · 00:05»). Una salida de otro día indica su día («mañana 05:30») y se muestra entonces sola. Los viajes suprimidos en la hora y las paradas sin servicio se muestran («5 min · suprimido 17:57 · 25 min») y ponen la fila en naranja, como un retraso de 5 minutos o más. Cuando una fila es demasiado larga, primero se quita la salida siguiente a la próxima, luego las supresiones: la próxima salida siempre se queda. El ajuste **Trayectos mostrados** fija el número de filas. Elige una parada seguida, o escribe cualquier parada (y una línea) en los ajustes del widget. Con **Varias paradas**, un widget muestra varios dispositivos de parada: los de una misma parada se reúnen bajo su nombre; para paradas distintas, cada parada empieza con una fila con su nombre.
- **Tráfico LiA**: el estado de cada línea, luego las alertas en curso y las de los próximos tres días, con su periodo. Toca una tarjeta para el texto completo. Las líneas seguidas, las escritas en los ajustes, o los dos tranvías y el funicular si no sigues ninguna.

### Escenas

Desencadenantes, una vez por cambio (la primera lectura solo sirve de referencia):

- **LiA: salida en breve**: una salida de una parada seguida sale dentro de 2, 3, 5, 10, 15 o 20 minutos, contados según su estimación en tiempo real.
- **LiA: salida suprimida**: un viaje de la próxima hora de una parada seguida se suprime, o no da servicio a la parada.
- **LiA: línea alterada**: una línea seguida pasa a alterada o muy alterada.
- **LiA: fin de la incidencia**: ya no hay ninguna incidencia en curso en la línea.
- **LiA: nuevo aviso de tráfico**: LiA publica una alerta sobre una línea seguida, en curso o próxima.

Cada uno da una frase lista, `{{triggerEvent.data.summary}}`, y sus valores (línea, destino, hora, retraso, título, texto, inicio y fin…). Las acciones **LiA: próximas salidas** y **LiA: tráfico de una línea** devuelven el mismo tipo de valores, para ponerlos en un mensaje o comprobarlos en una condición.

Ejemplos:

- Cuando el tranvía A hacia Grand Hameau sale de Hôtel de Ville dentro de 10 minutos → poner en verde la lámpara de la entrada.
- Cuando se suprime una salida de tu parada, o la línea C2 se desvía → enviar el resumen a tu móvil antes de salir.
- Cada día laborable a las 7:30 → leer las próximas salidas de tu parada y que el altavoz de la cocina las anuncie.

### Transporte

Solo cloud: los datos vienen de internet. El horario una vez al día, el tiempo real de toda la red en una petición, las alertas cada 5 minutos.

## Solución de problemas

- **«Desconocido o ambiguo»**: usa **Buscar una parada** y copia el nombre exacto o un identificador de andén (un nombre presente en varios lugares necesita un identificador de andén); para una línea, su nombre como en el vehículo («A», «C2», «9», «FUNI»).
- **«(teórico)» tras una salida**: el viaje está a más de dos horas, o LiA aún no lo sigue; la hora es la del horario.
- **Ninguna salida en la dirección escrita**: los destinos son los escritos en los vehículos («GRAND HAMEAU», «LA PLAGE», «PRE FLEURI»); vacía la dirección para verlos todos.
- **«Los datos abiertos de LiA no responden»**: la integración lo reintenta en cada lectura; mientras tanto, las salidas vienen del horario guardado.
- **Para informar de un problema**: pulsa **Diagnóstico** y copia las líneas que empiezan por «LiA diagnostic» de la pestaña Registros en un issue de GitHub o una respuesta en el foro, con las versiones de Gladys y de la integración.

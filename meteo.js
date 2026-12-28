// Réglages
const VILLE_DEPART = 'Kinshasa';
const HEURES_AFFICHEES = [2, 5, 8, 11, 14, 17, 20];

// Chaque ciel a son texte et ses codes météo. Son nom est aussi sa classe CSS
const CIELS = {
    clair:      { texte: 'Ciel dégagé', codes: [0, 1] },
    nuageux:    { texte: 'Nuageux',     codes: [2, 3] },
    brouillard: { texte: 'Brouillard',  codes: [45, 48] },
    pluie:      { texte: 'Pluie',       codes: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82] },
    neige:      { texte: 'Neige',       codes: [71, 73, 75, 77, 85, 86] },
    orage:      { texte: 'Orage',       codes: [95, 96, 99] }
};

const searchForm = document.getElementById('searchForm');
const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const statusMessage = document.getElementById('statusMessage');
const tempResult = document.getElementById('tempResult');


// Recherche

searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const ville = cityInput.value.trim();
    if (ville) {
        rechercher(ville);
    }
});

async function rechercher(ville) {
    statusMessage.textContent = 'Recherche en cours...';
    searchBtn.disabled = true;

    try {
        const lieu = await trouverLieu(ville);

        if (!lieu) {
            statusMessage.textContent = 'Ville introuvable. Veuillez réessayer.';
            return;
        }

        const meteo = await trouverMeteo(lieu.latitude, lieu.longitude);

        tempResult.classList.remove('hidden');
        afficherMaintenant(lieu, meteo);
        afficherJournee(meteo);
        afficherJours(meteo);

        statusMessage.textContent = '';
        cityInput.value = '';
        localStorage.setItem('ville', ville);

    } catch (error) {
        console.error(error);
        statusMessage.textContent = 'Une erreur est survenue lors de la connexion.';

    } finally {
        searchBtn.disabled = false;
    }
}


// Appels à l'API Open-Meteo

async function appeler(adresse) {
    const reponse = await fetch(adresse);
    if (!reponse.ok) {
        throw new Error('Erreur API : ' + reponse.status);
    }
    return reponse.json();
}

// Nom de la ville -> latitude et longitude
async function trouverLieu(ville) {
    const donnees = await appeler(
        'https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&format=json'
        + '&name=' + encodeURIComponent(ville)
    );

    if (!donnees.results) {
        return null;
    }
    return donnees.results[0];
}

// Latitude et longitude -> météo
async function trouverMeteo(latitude, longitude) {
    return appeler(
        'https://api.open-meteo.com/v1/forecast'
        + '?latitude=' + latitude
        + '&longitude=' + longitude
        + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day'
        + '&hourly=temperature_2m'
        + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
        + '&forecast_days=6&timezone=auto'
    );
}


// Affichage

function trouverCiel(code) {
    for (const nom in CIELS) {
        if (CIELS[nom].codes.includes(code)) {
            return nom;
        }
    }
    return 'nuageux';
}

function ecrire(id, valeur) {
    document.getElementById(id).textContent = valeur;
}

// L'API donne l'heure comme ceci : 2026-12-28T14:15
function lireHeure(date) {
    return Number(date.slice(11, 13));
}

function afficherMaintenant(lieu, meteo) {
    const actuel = meteo.current;
    const ciel = trouverCiel(actuel.weather_code);
    const heure = lireHeure(actuel.time) + ' h';

    // La classe du body change toutes les couleurs de la page
    document.body.className = ciel;
    if (actuel.is_day === 0 && (ciel === 'clair' || ciel === 'nuageux')) {
        document.body.classList.add('nuit');
    }

    ecrire('cityName', lieu.name);
    ecrire('cityDetails', lieu.country ? lieu.country + ', ' + heure : heure);
    ecrire('tempValue', Math.round(actuel.temperature_2m));
    ecrire('weatherDesc', CIELS[ciel].texte);
    ecrire('ressenti', Math.round(actuel.apparent_temperature));
    ecrire('humidite', actuel.relative_humidity_2m);
    ecrire('vent', Math.round(actuel.wind_speed_10m));
    ecrire('risquePluie', meteo.daily.precipitation_probability_max[0] ?? '--');
}

function afficherJournee(meteo) {
    // Les 24 premières valeurs sont celles d'aujourd'hui, de 0 h à 23 h
    const temperatures = meteo.hourly.temperature_2m.slice(0, 24);
    const mini = Math.min(...temperatures);
    const maxi = Math.max(...temperatures);

    // Position d'une heure : x en % de la largeur, y en pixels depuis le haut
    function position(heure) {
        const x = heure * 100 / 23;
        let y = 55;
        if (maxi > mini) {
            y = 15 + (maxi - temperatures[heure]) * 85 / (maxi - mini);
        }
        return { x, y };
    }

    // Le sol : on part du coin en bas à gauche et on finit en bas à droite
    let points = '0,170 ';
    for (let heure = 0; heure < 24; heure++) {
        const p = position(heure);
        points += p.x + ',' + p.y + ' ';
    }
    points += '100,170';
    document.getElementById('courbe').setAttribute('points', points);

    // Les températures écrites sous la courbe
    let html = '';
    for (const heure of HEURES_AFFICHEES) {
        const p = position(heure);
        html += `
            <div class="heure" style="left: ${p.x}%; top: ${p.y}px">
                <b>${Math.round(temperatures[heure])}°</b>
                <span>${heure} h</span>
            </div>`;
    }
    document.getElementById('heures').innerHTML = html;

    // Le soleil se place à l'heure de la ville
    const maintenant = position(lireHeure(meteo.current.time));
    const dessin = document.getElementById('dessin');
    dessin.style.left = maintenant.x + '%';
    dessin.style.top = maintenant.y + 'px';
}

function afficherJours(meteo) {
    const jours = meteo.daily;
    let html = '';

    // On commence à 1 parce que 0, c'est aujourd'hui
    for (let i = 1; i <= 5; i++) {
        const ciel = trouverCiel(jours.weather_code[i]);
        const date = new Date(jours.time[i] + 'T12:00');
        const nomJour = date.toLocaleDateString('fr-FR', { weekday: 'long' });

        html += `
            <div class="jour ${ciel}">
                <h3>${nomJour}</h3>
                <p>${CIELS[ciel].texte}</p>
                <p class="temperatures">
                    ${Math.round(jours.temperature_2m_max[i])}°
                    <span>${Math.round(jours.temperature_2m_min[i])}°</span>
                </p>
            </div>`;
    }
    document.getElementById('jours').innerHTML = html;
}


// Au chargement : la dernière ville cherchée, sinon la ville de départ
rechercher(localStorage.getItem('ville') || VILLE_DEPART);
